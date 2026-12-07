import { motion } from "motion/react";
import { EXPO_OUT, usePrefersReducedMotion } from "@/components/motion/MotionPrimitives";
import { diffDaysIso, formatDateBr, toIsoDate } from "@/domain/format";
import { getIrrigationComputedStatus } from "@/domain/status";
import type { Irrigacao, Plantio } from "@/domain/types";
import { cn } from "@/lib/utils";

interface PhenologyBarProps {
  plantio: Plantio;
  irrigacoes: Irrigacao[];
}

/**
 * Faixa de Canteiro Vivo (Signature Move):
 * mostra o percurso cronológico entre a data do plantio e a colheita prevista,
 * plotando cada tarefa de irrigação pelo seu estado real (realizada, atrasada ou futura).
 */
export function PhenologyBar({ plantio, irrigacoes }: PhenologyBarProps) {
  const reduced = usePrefersReducedMotion();
  const hoje = toIsoDate();
  const totalDias = Math.max(1, diffDaysIso(plantio.dataColheitaPrevista, plantio.dataPlantio));
  const diasDecorridos = Math.min(
    totalDias,
    Math.max(0, diffDaysIso(hoje, plantio.dataPlantio)),
  );
  const progresso = plantio.situacao === "colhido" ? 100 : Math.round((diasDecorridos / totalDias) * 100);

  const tarefas = irrigacoes
    .filter((i) => i.plantioId === plantio.id)
    .sort((a, b) => a.dataPrevista.localeCompare(b.dataPrevista));

  const realizadas = tarefas.filter((t) => t.status === "realizada").length;
  const atrasadas = tarefas.filter((t) => getIrrigationComputedStatus(t, hoje) === "atrasada").length;

  const step = Math.max(1, Math.ceil(tarefas.length / 14));
  const marcadores = tarefas.filter((_, idx) => idx % step === 0 || idx === tarefas.length - 1);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-muted-foreground tabular-nums">
        <span>
          Plantio <strong className="font-mono text-foreground">{formatDateBr(plantio.dataPlantio)}</strong>
        </span>
        <span>
          {realizadas}/{tarefas.length} regas
          {atrasadas > 0 ? (
            <span className="ml-1.5 font-semibold text-destructive">· {atrasadas} atrasada(s)</span>
          ) : null}
        </span>
        <span>
          Colheita <strong className="font-mono text-foreground">{formatDateBr(plantio.dataColheitaPrevista)}</strong>
        </span>
      </div>

      <div className="relative h-5 flex items-center">
        <div className="h-1.5 w-full rounded-full bg-surface-subtle overflow-hidden">
          <motion.div
            initial={reduced ? false : { scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 0.55, ease: EXPO_OUT }}
            style={{ width: `${progresso}%`, transformOrigin: "left center" }}
            className={cn(
              "h-full rounded-full transition-colors duration-300 motion-reduce:transition-none",
              plantio.situacao === "colhido"
                ? "bg-[var(--harvest)]"
                : atrasadas > 0
                  ? "bg-[var(--water)]"
                  : "bg-primary",
            )}
          />
        </div>

        <div className="pointer-events-none absolute inset-0 flex items-center">
          {marcadores.map((m, idx) => {
            const offset = Math.min(
              98,
              Math.max(2, Math.round((diffDaysIso(m.dataPrevista, plantio.dataPlantio) / totalDias) * 100)),
            );
            const st = getIrrigationComputedStatus(m, hoje);
            const statusLabel =
              st === "realizada"
                ? "Rega realizada"
                : st === "atrasada"
                  ? "Rega atrasada"
                  : "Rega programada";
            return (
              <motion.span
                key={m.id}
                title={`${formatDateBr(m.dataPrevista)} · ${statusLabel}`}
                initial={reduced ? false : { scale: 0.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{
                  duration: 0.25,
                  delay: reduced ? 0 : Math.min(idx * 0.025, 0.28),
                  ease: EXPO_OUT,
                }}
                style={{ left: `${offset}%` }}
                className={cn(
                  "pointer-events-auto cursor-default absolute -translate-x-1/2 rounded-full border transition-[transform,colors] duration-150 hover:scale-150 motion-reduce:transition-none motion-reduce:hover:scale-100",
                  st === "realizada" && "size-2.5 bg-[var(--water)] border-white",
                  st === "atrasada" &&
                    "size-3 bg-destructive border-white ring-2 ring-[var(--destructive-soft)]",
                  st === "pendente" && "size-2 bg-card border-muted-foreground/50",
                )}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
