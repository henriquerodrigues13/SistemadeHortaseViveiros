import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  CheckCircle2,
  Droplets,
  ListChecks,
  PackageCheck,
  RotateCcw,
  Sprout,
} from "lucide-react";
import { toast } from "sonner";
import { EXPO_OUT, OperationalRow, usePrefersReducedMotion } from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  addDaysIso,
  formatDateBr,
  toIsoDate,
} from "@/domain/rules";
import {
  useAgenda,
  useDesfazerIrrigacao,
  useEspecies,
  useHortas,
  useRealizarIrrigacao,
} from "@/services/api/hooks";
import { DomainError } from "@/domain/types";
import { cn } from "@/lib/utils";

type EventoTipo = "irrigacao" | "plantio" | "colheita_prevista";

/** Turnos de rega que a API informa para espécies de alta necessidade de água. */
const TURNO_LABEL: Record<string, string> = { manha: "manhã", tarde: "tarde" };

function diasEntre(inicio: string, fim: string): number {
  return Math.round((Date.parse(fim) - Date.parse(inicio)) / 86_400_000);
}

interface EventoCronograma {
  id: string;
  tipo: EventoTipo;
  data: string;
  hortaId: string;
  hortaNome: string;
  especieNome: string;
  canteiro: string;
  atrasado: boolean;
  realizada: boolean;
  irrigacaoId?: string;
  meta: string;
}

export function CronogramaPage() {
  const { data: hortasApi = [] } = useHortas();
  const { data: especiesList = [] } = useEspecies({ incluirInativas: true });
  const { data: agenda } = useAgenda();
  const realizarIrrigacaoMutation = useRealizarIrrigacao();
  const desfazerIrrigacaoMutation = useDesfazerIrrigacao();
  const hortas = hortasApi;
  const plantios = agenda?.plantios ?? [];

  const todayIso = toIsoDate();
  const [hortaFiltro, setHortaFiltro] = useState("todas");
  const [periodoFiltro, setPeriodoFiltro] = useState<"hoje" | "7dias" | "30dias" | "atrasados" | "todos" | "personalizado">("7dias");
  const [tipoFiltro, setTipoFiltro] = useState<"todos" | EventoTipo>("todos");
  const [dataInicio, setDataInicio] = useState(addDaysIso(todayIso, -7));
  const [dataFim, setDataFim] = useState(addDaysIso(todayIso, 30));
  const [modoVisao, setModoVisao] = useState<"lista" | "calendario">("lista");
  const [historicoLimite, setHistoricoLimite] = useState(25);
  const reducedMotion = usePrefersReducedMotion();

  const especieMap = useMemo(
    () => new Map((especiesList ?? []).map((e) => [e.id, e])),
    [especiesList],
  );
  const hortaMap = useMemo(
    () => new Map(hortas.map((h) => [h.id, h])),
    [hortas],
  );
  const plantioMap = useMemo(
    () => new Map(plantios.map((p) => [p.id, p])),
    [plantios],
  );

  // RF11: o cronograma já vem consolidado da API (plantio, irrigação e colheita prevista)
  const eventos = useMemo(() => {
    const lista: EventoCronograma[] = [];

    for (const ev of agenda?.eventos ?? []) {
      const horta = hortaMap.get(ev.hortaId);
      const base = {
        hortaId: ev.hortaId,
        hortaNome: horta?.nome ?? "",
        especieNome: ev.especieNome,
        canteiro: "",
      };
      const turno = ev.turno ? ` · ${TURNO_LABEL[ev.turno] ?? ev.turno}` : "";

      if (ev.tipo === "irrigacao") {
        const realizada = ev.status === "realizada";
        const atrasada = ev.status === "atrasada";
        lista.push({
          id: `ev-irr-${ev.irrigacaoId}`,
          tipo: "irrigacao",
          data: ev.data,
          ...base,
          atrasado: atrasada,
          realizada,
          irrigacaoId: ev.irrigacaoId,
          meta: realizada
            ? `Realizada em ${formatDateBr(ev.dataRealizada ?? ev.data)}${ev.usuarioNome ? ` por ${ev.usuarioNome}` : ""}`
            : atrasada
              ? `Irrigação vencida e sem registro${turno}`
              : `Irrigação programada${turno}`,
        });
      } else if (ev.tipo === "plantio") {
        lista.push({
          id: `ev-plt-${ev.plantioId}`,
          tipo: "plantio",
          data: ev.data,
          ...base,
          atrasado: false,
          realizada: true,
          meta: `#${ev.plantioId} · ${ev.quantidade} plantas`,
        });
      } else {
        const plantio = plantioMap.get(ev.plantioId);
        lista.push({
          id: `ev-col-${ev.plantioId}`,
          tipo: "colheita_prevista",
          data: ev.data,
          ...base,
          atrasado: plantio ? plantio.situacao !== "colhido" && ev.data < todayIso : false,
          realizada: plantio?.situacao === "colhido",
          meta: `#${ev.plantioId} · Previsão de colheita (${plantio ? diasEntre(plantio.dataPlantio, ev.data) : 0} dias)`,
        });
      }
    }

    return lista.sort((a, b) => a.data.localeCompare(b.data));
  }, [agenda?.eventos, hortaMap, plantioMap, todayIso]);

  const eventosFiltrados = useMemo(() => {
    return eventos.filter((ev) => {
      if (hortaFiltro !== "todas" && ev.hortaId !== hortaFiltro) return false;
      if (tipoFiltro !== "todos" && ev.tipo !== tipoFiltro) return false;

      if (periodoFiltro === "hoje") return ev.data === todayIso || ev.atrasado;
      if (periodoFiltro === "atrasados") return ev.atrasado;
      if (periodoFiltro === "7dias") {
        return (ev.data >= todayIso && ev.data <= addDaysIso(todayIso, 7)) || ev.atrasado;
      }
      if (periodoFiltro === "30dias") {
        return (ev.data >= todayIso && ev.data <= addDaysIso(todayIso, 30)) || ev.atrasado;
      }
      if (periodoFiltro === "personalizado") {
        return ev.data >= dataInicio && ev.data <= dataFim;
      }
      return true;
    });
  }, [eventos, hortaFiltro, tipoFiltro, periodoFiltro, todayIso, dataInicio, dataFim]);

  // Histórico de irrigações realizadas (RF12)
  const historicoIrrigacoes = useMemo(() => {
    return (agenda?.historico ?? [])
      .filter((i) => i.status === "realizada" && (hortaFiltro === "todas" || i.hortaId === hortaFiltro))
      .sort((a, b) => (b.dataRealizada ?? b.dataPrevista).localeCompare(a.dataRealizada ?? a.dataPrevista));
  }, [agenda?.historico, hortaFiltro]);

  // Grade mensal simples centrada no mês atual
  const diasCalendario = useMemo(() => {
    const [ano, mes] = todayIso.split("-").map(Number);
    const primeiroDia = new Date(ano, mes - 1, 1);
    const totalDias = new Date(ano, mes, 0).getDate();
    const prefixoVazio = primeiroDia.getDay();
    const cells: Array<{ iso: string | null; dia: number | null }> = [];
    for (let i = 0; i < prefixoVazio; i++) cells.push({ iso: null, dia: null });
    for (let d = 1; d <= totalDias; d++) {
      const iso = `${ano}-${String(mes).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      cells.push({ iso, dia: d });
    }
    return {
      tituloMes: primeiroDia.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }),
      cells,
    };
  }, [todayIso]);

  const handleRegar = async (irrigacaoId: string, especie: string) => {
    try {
      await realizarIrrigacaoMutation.mutateAsync(irrigacaoId);
      toast.success(`Rega de ${especie} registrada com data, hora e responsável.`);
    } catch (err) {
      toast.error(err instanceof DomainError ? err.mensagem : "Não foi possível registrar a rega.");
    }
  };

  const handleDesfazer = async (irrigacaoId: string) => {
    try {
      await desfazerIrrigacaoMutation.mutateAsync(irrigacaoId);
      toast.info("Irrigação reaberta como pendente.");
    } catch (err) {
      toast.error(err instanceof DomainError ? err.mensagem : "Não foi possível reabrir a irrigação.");
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-foreground">
            Cronograma de Plantio, Irrigação e Colheita
          </h1>
          <p className="text-sm text-muted-foreground">
            Acompanhe tarefas atrasadas em destaque, execute regas no celular com um toque e consulte o histórico.
          </p>
        </div>

        <ToggleGroup
          type="single"
          value={modoVisao}
          onValueChange={(v) => {
            if (v === "lista" || v === "calendario") setModoVisao(v);
          }}
          className="bg-card border rounded-lg p-1 self-start"
        >
          <ToggleGroupItem value="lista" aria-label="Visão em lista" className="gap-1.5 text-xs px-3">
            <ListChecks className="size-3.5" />
            Linha do tempo
          </ToggleGroupItem>
          <ToggleGroupItem value="calendario" aria-label="Visão em calendário" className="gap-1.5 text-xs px-3">
            <CalendarIcon className="size-3.5" />
            Calendário mensal
          </ToggleGroupItem>
        </ToggleGroup>
      </div>

      {/* Filtros por Horta, Período e Tipo (RF11) */}
      <div className="rounded-xl border bg-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Select value={hortaFiltro} onValueChange={setHortaFiltro}>
          <SelectTrigger aria-label="Filtrar por horta">
            <SelectValue placeholder="Todas as unidades" />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value="todas">Todas as unidades ({hortas.length})</SelectItem>
              {hortas.map((h) => (
                <SelectItem key={h.id} value={h.id}>
                  {h.nome}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>

        <Select
          value={periodoFiltro}
          onValueChange={(v) => setPeriodoFiltro(v as typeof periodoFiltro)}
        >
          <SelectTrigger aria-label="Filtrar por período">
            <SelectValue placeholder="Período" />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value="hoje">Hoje + atrasados</SelectItem>
              <SelectItem value="atrasados">Somente atrasados</SelectItem>
              <SelectItem value="7dias">Próximos 7 dias + atrasados</SelectItem>
              <SelectItem value="30dias">Próximos 30 dias + atrasados</SelectItem>
              <SelectItem value="todos">Todo o ciclo</SelectItem>
              <SelectItem value="personalizado">Intervalo personalizado</SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>

        <Select value={tipoFiltro} onValueChange={(v) => setTipoFiltro(v as typeof tipoFiltro)}>
          <SelectTrigger aria-label="Filtrar por tipo de evento">
            <SelectValue placeholder="Tipo de tarefa" />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value="todos">Todos os eventos</SelectItem>
              <SelectItem value="irrigacao">Somente irrigações</SelectItem>
              <SelectItem value="plantio">Somente plantios</SelectItem>
              <SelectItem value="colheita_prevista">Colheitas previstas</SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>

        {periodoFiltro === "personalizado" ? (
          <div className="flex items-center gap-2">
            <Input
              type="date"
              value={dataInicio}
              onChange={(e) => setDataInicio(e.target.value)}
              aria-label="Data inicial"
            />
            <Input
              type="date"
              value={dataFim}
              onChange={(e) => setDataFim(e.target.value)}
              aria-label="Data final"
            />
          </div>
        ) : (
          <div className="flex items-center justify-between rounded-md bg-surface-subtle/70 px-3 py-2 text-xs text-muted-foreground">
            <span>Eventos exibidos</span>
            <strong className="font-mono text-sm text-foreground tabular-nums">
              {eventosFiltrados.length}
            </strong>
          </div>
        )}
      </div>

      <Tabs defaultValue="agenda" className="flex flex-col gap-4">
        <TabsList className="self-start">
          <TabsTrigger value="agenda">Agenda de Tarefas ({eventosFiltrados.length})</TabsTrigger>
          <TabsTrigger value="historico">Histórico de Irrigações ({historicoIrrigacoes.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="agenda" className="mt-0">
          {modoVisao === "calendario" ? (
            <motion.div
              key="calendario"
              initial={reducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, ease: EXPO_OUT }}
              className="rounded-xl border bg-card p-4 sm:p-5 flex flex-col gap-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold capitalize">
                  {diasCalendario.tituloMes}
                </h2>
                <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <span className="size-2.5 rounded-full bg-destructive" /> Atrasada
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="size-2.5 rounded-full bg-[var(--water)]" /> Irrigação
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="size-2.5 rounded-full bg-[var(--harvest)]" /> Colheita prevista
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-muted-foreground">
                {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((d) => (
                  <div key={d} className="py-1">
                    {d}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {diasCalendario.cells.map((cell, idx) => {
                  if (!cell.iso) {
                    return <div key={`empty-${idx}`} className="min-h-16 sm:min-h-20 rounded-lg bg-surface-subtle/30" />;
                  }
                  const doDia = eventos.filter(
                    (e) =>
                      e.data === cell.iso &&
                      (hortaFiltro === "todas" || e.hortaId === hortaFiltro) &&
                      (tipoFiltro === "todos" || e.tipo === tipoFiltro),
                  );
                  const temAtraso = doDia.some((e) => e.atrasado);
                  const isHoje = cell.iso === todayIso;
                  return (
                    <div
                      key={cell.iso}
                      className={cn(
                        "min-h-16 sm:min-h-20 rounded-lg border p-1.5 flex flex-col gap-1 text-left",
                        isHoje && "ring-2 ring-primary bg-primary/5",
                        temAtraso && "border-[var(--destructive-border)] bg-[var(--destructive-soft)]/30",
                      )}
                    >
                      <span className="font-mono text-[11px] font-semibold text-foreground">
                        {cell.dia}
                      </span>
                      <div className="flex flex-col gap-0.5 overflow-hidden">
                        {doDia.slice(0, 2).map((ev) => (
                          <span
                            key={ev.id}
                            className={cn(
                              "truncate rounded px-1 py-0.5 text-[10px] font-medium",
                              ev.atrasado
                                ? "bg-[var(--destructive-soft)] text-destructive"
                                : ev.tipo === "irrigacao"
                                  ? "bg-[var(--water-soft)] text-[var(--water)]"
                                  : ev.tipo === "colheita_prevista"
                                    ? "bg-[var(--harvest-soft)] text-[var(--harvest)]"
                                    : "bg-primary/10 text-primary",
                            )}
                          >
                            {ev.especieNome}
                          </span>
                        ))}
                        {doDia.length > 2 ? (
                          <span className="text-[10px] text-muted-foreground font-mono">
                            +{doDia.length - 2}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          ) : (
            <div className="rounded-xl border bg-card divide-y divide-border overflow-hidden">
              {eventosFiltrados.length === 0 ? (
                <div className="p-8 text-center text-sm text-muted-foreground">
                  Nenhuma tarefa encontrada para os filtros selecionados.
                </div>
              ) : (
                <AnimatePresence initial={false}>
                  {eventosFiltrados.map((ev) => (
                    <OperationalRow
                      key={ev.id}
                      className={cn(
                        "p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors duration-200 hover:bg-surface-subtle/35",
                        ev.atrasado && "bg-[var(--destructive-soft)]/35 hover:bg-[var(--destructive-soft)]/50",
                      )}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={cn(
                            "size-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5",
                            ev.atrasado
                              ? "bg-[var(--destructive-soft)] text-destructive"
                              : ev.tipo === "irrigacao"
                                ? "bg-[var(--water-soft)] text-[var(--water)]"
                                : ev.tipo === "colheita_prevista"
                                  ? "bg-[var(--harvest-soft)] text-[var(--harvest)]"
                                  : "bg-primary/10 text-primary",
                          )}
                        >
                          {ev.atrasado ? (
                            <AlertTriangle className="size-4" aria-hidden="true" />
                          ) : ev.tipo === "irrigacao" ? (
                            <Droplets className="size-4" aria-hidden="true" />
                          ) : ev.tipo === "colheita_prevista" ? (
                            <PackageCheck className="size-4" aria-hidden="true" />
                          ) : (
                            <Sprout className="size-4" aria-hidden="true" />
                          )}
                        </div>

                        <div className="flex flex-col gap-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-foreground">
                              {formatDateBr(ev.data)}
                            </span>
                            <span className="text-sm font-semibold text-foreground">
                              {ev.especieNome}
                            </span>
                            {ev.atrasado ? (
                              <Badge variant="destructive" className="text-[11px]">
                                Atrasada
                              </Badge>
                            ) : ev.realizada && ev.tipo === "irrigacao" ? (
                              <Badge
                                variant="outline"
                                className="text-[11px] border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--success)]"
                              >
                                Realizada
                              </Badge>
                            ) : ev.tipo === "colheita_prevista" ? (
                              <Badge
                                variant="outline"
                                className="text-[11px] border-[var(--harvest-border)] bg-[var(--harvest-soft)] text-[var(--harvest)]"
                              >
                                Colheita prevista
                              </Badge>
                            ) : ev.tipo === "plantio" ? (
                              <Badge variant="secondary" className="text-[11px]">
                                Plantio
                              </Badge>
                            ) : (
                              <Badge
                                variant="outline"
                                className="text-[11px] border-[var(--water-border)] bg-[var(--water-soft)] text-[var(--water)]"
                              >
                                Irrigação
                              </Badge>
                            )}
                          </div>
                          <span className="text-xs text-muted-foreground">
                            {ev.hortaNome} — {ev.meta}
                          </span>
                        </div>
                      </div>

                      {ev.tipo === "irrigacao" && ev.irrigacaoId ? (
                        ev.realizada ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => handleDesfazer(ev.irrigacaoId!)}
                            className="min-h-11 sm:min-h-9 shrink-0 text-muted-foreground"
                          >
                            <RotateCcw data-icon="inline-start" />
                            Reabrir
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => handleRegar(ev.irrigacaoId!, ev.especieNome)}
                            className="min-h-11 sm:min-h-9 shrink-0 bg-[var(--water)] hover:bg-[var(--water)]/90 text-white"
                          >
                            <Droplets data-icon="inline-start" />
                            Registrar rega
                          </Button>
                        )
                      ) : null}
                    </OperationalRow>
                  ))}
                </AnimatePresence>
              )}
            </div>
          )}
        </TabsContent>

        <TabsContent value="historico" className="mt-0">
          <div className="rounded-xl border bg-card divide-y divide-border">
            {historicoIrrigacoes.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">
                Nenhuma irrigação concluída no filtro atual.
              </div>
            ) : (
              historicoIrrigacoes.slice(0, historicoLimite).map((irr) => {
                const plantio = plantioMap.get(irr.plantioId);
                const especie = plantio ? especieMap.get(plantio.especieId) : undefined;
                const horta = hortaMap.get(irr.hortaId);
                return (
                  <div
                    key={irr.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="flex items-start gap-3">
                      <CheckCircle2 className="size-4 text-[var(--success)] mt-1 shrink-0" aria-hidden="true" />
                      <div className="flex flex-col gap-0.5">
                        <span className="text-sm font-semibold text-foreground">
                          {especie?.nomePopular ?? "Plantio"}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {horta?.nome} · Prevista para {formatDateBr(irr.dataPrevista)}
                        </span>
                      </div>
                    </div>
                    <div className="text-xs text-muted-foreground sm:text-right">
                      <div>
                        Realizada em{" "}
                        <strong className="font-mono text-foreground">
                          {formatDateBr(irr.dataRealizada ?? irr.dataPrevista)} {irr.horaRealizada ?? ""}
                        </strong>
                      </div>
                      <div>Responsável: {irr.realizadaPorNome ?? "Equipe de campo"}</div>
                    </div>
                  </div>
                );
              })
            )}
            {historicoIrrigacoes.length > historicoLimite ? (
              <div className="p-3 flex items-center justify-center bg-surface-subtle/40">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setHistoricoLimite((n) => n + 50)}
                >
                  Carregar mais irrigações ({historicoIrrigacoes.length - historicoLimite} restantes)
                </Button>
              </div>
            ) : null}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
