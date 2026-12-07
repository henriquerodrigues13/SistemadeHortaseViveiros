import { AnimatePresence } from "motion/react";
import { CheckCircle2, Droplets, PackageCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { UrgencyBadge } from "@/components/domain/UrgencyBadge";
import { OperationalRow } from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDateBr } from "@/domain/format";
import { DomainError } from "@/domain/types";
import { useSession } from "@/services/session";
import {
  useAlertas,
  useAlternarNotificacaoHorta,
  useHortas,
  useRealizarIrrigacao,
} from "@/services/api/hooks";
import { cn } from "@/lib/utils";

export function AlertasPage() {
  const { user: currentUser } = useSession();
  const { data: visibleHortas = [] } = useHortas();
  const { data: urgentAlerts = [] } = useAlertas();
  const realizarIrrigacaoMutation = useRealizarIrrigacao();
  const alternarNotificacao = useAlternarNotificacaoHorta();

  const canToggleEmail = currentUser?.perfil !== "responsavel";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-foreground">
          Alertas Operacionais e Notificações por E-mail
        </h1>
        <p className="text-sm text-muted-foreground">
          Alertas ordenados por urgência (atrasados primeiro) com cor e texto explícito, além do resumo diário com política de retentativa (3× a cada 15 min).
        </p>
      </div>

      <Tabs defaultValue="alertas" className="flex flex-col gap-4">
        <TabsList className="self-start">
          <TabsTrigger value="alertas">
            Alertas Ativos ({urgentAlerts.length})
          </TabsTrigger>
          <TabsTrigger value="emails">
            Resumo Diário por E-mail
          </TabsTrigger>
        </TabsList>

        <TabsContent value="alertas" className="mt-0">
          {urgentAlerts.length === 0 ? (
            <div className="rounded-xl border border-[var(--success-border)] bg-[var(--success-soft)] p-6 flex items-center gap-3 text-sm text-[var(--success)]">
              <CheckCircle2 className="size-5 shrink-0" />
              <span>Nenhuma tarefa vencida ou prevista para até 1 dia nas suas unidades.</span>
            </div>
          ) : (
            <div className="rounded-xl border bg-card divide-y divide-border overflow-hidden">
              <AnimatePresence initial={false}>
                {urgentAlerts.map((alerta) => (
                  <OperationalRow
                    key={alerta.id}
                    className={cn(
                      "p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors duration-200 hover:bg-surface-subtle/35",
                      alerta.urgencia === "atrasado" && "bg-[var(--destructive-soft)]/35 hover:bg-[var(--destructive-soft)]/50",
                    )}
                  >
                    <div className="flex flex-col gap-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <UrgencyBadge urgencia={alerta.urgencia} texto={alerta.textoUrgencia} />
                        <span className="text-sm font-semibold text-foreground">
                          {alerta.especieNome}
                        </span>
                        <Badge variant="outline" className="text-xs">
                          {alerta.tipo === "irrigacao" ? "Irrigação" : "Colheita prevista"}
                        </Badge>
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {alerta.hortaNome}{alerta.canteiro ? ` · ${alerta.canteiro}` : ""} · Previsto para{" "}
                        <strong className="font-mono text-foreground">
                          {formatDateBr(alerta.dataPrevista)}
                        </strong>
                      </span>
                    </div>

                    {alerta.tipo === "irrigacao" && alerta.irrigacaoId ? (
                      <Button
                        type="button"
                        size="sm"
                        onClick={async () => {
                          try {
                            await realizarIrrigacaoMutation.mutateAsync(alerta.irrigacaoId!);
                            toast.success(`Irrigação de ${alerta.especieNome} concluída.`);
                          } catch (err) {
                            toast.error(err instanceof DomainError ? err.mensagem : "Não foi possível registrar a rega.");
                          }
                        }}
                        className="min-h-11 sm:min-h-9 shrink-0 bg-[var(--water)] hover:bg-[var(--water)]/90 text-white"
                      >
                        <Droplets data-icon="inline-start" />
                        Registrar rega
                      </Button>
                    ) : (
                      <Button asChild size="sm" variant="outline" className="min-h-11 sm:min-h-9 shrink-0">
                        <Link to="/colheitas">
                          <PackageCheck data-icon="inline-start" />
                          Ir para Colheitas
                        </Link>
                      </Button>
                    )}
                  </OperationalRow>
                ))}
              </AnimatePresence>
            </div>
          )}
        </TabsContent>

        <TabsContent value="emails" className="mt-0 flex flex-col gap-6">
          {/* Configuração por unidade (RF21) */}
          <section className="rounded-xl border bg-card p-4 sm:p-5 flex flex-col gap-4">
            <h2 className="font-display text-lg font-semibold text-foreground">
              Disparo de resumo diário por unidade
            </h2>
            <div className="grid gap-3">
              {visibleHortas.map((h) => (
                <div
                  key={h.id}
                  className="rounded-lg border bg-background/60 p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="flex flex-col gap-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-foreground">{h.nome}</span>
                      <Badge variant={h.notificacaoEmailAtiva ? "default" : "secondary"} className="text-[11px]">
                        {h.notificacaoEmailAtiva ? "E-mail ativo" : "Desativado"}
                      </Badge>
                    </div>
                    <span className="text-xs text-muted-foreground">{h.localizacao}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {canToggleEmail ? (
                      <label className="flex items-center gap-2 text-xs text-muted-foreground mr-2 cursor-pointer">
                        <Switch
                          checked={h.notificacaoEmailAtiva}
                          onCheckedChange={async (checked) => {
                            try {
                              await alternarNotificacao.mutateAsync({ id: h.id, ativa: checked });
                              toast.success(
                                `Resumo diário ${checked ? "habilitado" : "desabilitado"} para ${h.nome}.`,
                              );
                            } catch (err) {
                              toast.error(err instanceof DomainError ? err.mensagem : "Não foi possível alterar o resumo.");
                            }
                          }}
                        />
                        <span>Ativar envio diário</span>
                      </label>
                    ) : null}

                  </div>
                </div>
              ))}
            </div>
          </section>

        </TabsContent>
      </Tabs>
    </div>
  );
}
