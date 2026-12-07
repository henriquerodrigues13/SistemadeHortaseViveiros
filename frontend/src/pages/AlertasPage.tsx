import { useState } from "react";
import { AnimatePresence } from "motion/react";
import {
  AlertCircle,
  CheckCircle2,
  Droplets,
  Mail,
  PackageCheck,
  RefreshCw,
  Send,
} from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { UrgencyBadge } from "@/components/domain/UrgencyBadge";
import { OperationalRow } from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDateBr, formatDateTimeBr } from "@/domain/rules";
import { DomainError } from "@/domain/types";
import { useSemeia } from "@/services/store";
import {
  useAlertas,
  useAlternarNotificacaoHorta,
  useHortas,
  useRealizarIrrigacao,
} from "@/services/api/hooks";
import { cn } from "@/lib/utils";

export function AlertasPage() {
  const { currentUser, visibleLogsEmail, dispatchDailySummaryEmail, retryEmailLog } = useSemeia();
  const { data: visibleHortas = [] } = useHortas();
  const { data: urgentAlerts = [] } = useAlertas();
  const realizarIrrigacaoMutation = useRealizarIrrigacao();
  const alternarNotificacao = useAlternarNotificacaoHorta();

  const [previewLogId, setPreviewLogId] = useState<string | null>(null);
  const canToggleEmail = currentUser?.perfil !== "responsavel";

  const handleDispatch = (hortaId: string, simularFalha: boolean) => {
    try {
      const log = dispatchDailySummaryEmail(hortaId, simularFalha);
      setPreviewLogId(log.id);
      if (log.status === "enviado") {
        toast.success(`Resumo diário de ${log.hortaNome} enviado (modo console).`);
      } else {
        toast.error(
          `Falha no envio SMTP de ${log.hortaNome}. Retentativa 1/3 agendada em 15 minutos.`,
        );
      }
    } catch (err) {
      toast.error(err instanceof DomainError ? err.mensagem : "Erro ao enviar e-mail.");
    }
  };

  const handleRetry = (logId: string, simularSucesso: boolean) => {
    try {
      const updated = retryEmailLog(logId, simularSucesso);
      if (updated.status === "enviado") {
        toast.success(`Reenvio #${updated.tentativas} entregue com sucesso!`);
      } else if (updated.status === "falha_definitiva") {
        toast.error(
          `Falha definitiva registrada após ${updated.tentativas}/${updated.maxTentativas} tentativas (RNF09).`,
        );
      } else {
        toast.warning(
          `Tentativa ${updated.tentativas}/${updated.maxTentativas} falhou; próximo reenvio em 15 min.`,
        );
      }
    } catch (err) {
      toast.error(err instanceof DomainError ? err.mensagem : "Erro no reenvio.");
    }
  };

  const logSelecionado =
    visibleLogsEmail.find((l) => l.id === previewLogId) ?? visibleLogsEmail[0] ?? null;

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
            Resumo Diário por E-mail ({visibleLogsEmail.length})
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

                    <Button
                      type="button"
                      size="sm"
                      disabled={!h.notificacaoEmailAtiva}
                      onClick={() => handleDispatch(h.id, false)}
                    >
                      <Send data-icon="inline-start" />
                      Enviar agora
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={!h.notificacaoEmailAtiva}
                      onClick={() => handleDispatch(h.id, true)}
                    >
                      <AlertCircle data-icon="inline-start" />
                      Simular falha SMTP
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Fila de Reenvios RNF09 + Prévia */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <section className="xl:col-span-7 rounded-xl border bg-card p-4 sm:p-5 flex flex-col gap-3">
              <h2 className="font-display text-lg font-semibold text-foreground">
                Registro de envios e retentativas (15 min × 3 tentativas)
              </h2>

              <div className="flex flex-col gap-3">
                {visibleLogsEmail.map((log) => (
                  <div
                    key={log.id}
                    className={cn(
                      "rounded-lg border p-3.5 flex flex-col gap-2.5 cursor-pointer transition-colors",
                      logSelecionado?.id === log.id && "ring-2 ring-primary/40",
                      log.status === "falha_definitiva" &&
                        "border-[var(--destructive-border)] bg-[var(--destructive-soft)]/30",
                    )}
                    onClick={() => setPreviewLogId(log.id)}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Mail className="size-4 text-muted-foreground" aria-hidden="true" />
                        <span className="font-semibold text-sm text-foreground">{log.hortaNome}</span>
                      </div>
                      <Badge
                        variant={
                          log.status === "enviado"
                            ? "secondary"
                            : log.status === "falha_definitiva"
                              ? "destructive"
                              : "outline"
                        }
                      >
                        {log.status === "enviado"
                          ? `Enviado (${log.tentativas}/${log.maxTentativas})`
                          : log.status === "falha_definitiva"
                            ? `Falha definitiva (${log.tentativas}/${log.maxTentativas})`
                            : `Aguardando reenvio (${log.tentativas}/${log.maxTentativas})`}
                      </Badge>
                    </div>

                    <div className="flex flex-col gap-1 text-xs text-muted-foreground">
                      {log.historico.map((h) => (
                        <div key={h.tentativa} className="flex items-start justify-between gap-2">
                          <span>
                            <strong className="font-mono text-foreground">#{h.tentativa}</strong> · {h.detalhe}
                          </span>
                          <span className="font-mono shrink-0">{formatDateTimeBr(h.dataHora)}</span>
                        </div>
                      ))}
                    </div>

                    {log.status === "aguardando_reenvio" ? (
                      <div className="flex flex-wrap gap-2 pt-1" onClick={(e) => e.stopPropagation()}>
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() => handleRetry(log.id, false)}
                        >
                          <RefreshCw data-icon="inline-start" />
                          Avançar 15 min (simular nova falha)
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          onClick={() => handleRetry(log.id, true)}
                        >
                          <CheckCircle2 data-icon="inline-start" />
                          Avançar 15 min (entregar agora)
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </section>

            <section className="xl:col-span-5 rounded-xl border bg-card p-4 sm:p-5 flex flex-col gap-3">
              <h2 className="font-display text-lg font-semibold text-foreground">
                Prévia do e-mail diário (modo console)
              </h2>
              {logSelecionado ? (
                <pre className="rounded-lg bg-[var(--rail)] text-[var(--rail-foreground)] p-4 text-xs font-mono whitespace-pre-wrap leading-relaxed overflow-x-auto">
                  {logSelecionado.conteudoResumo}
                </pre>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Selecione ou dispare um resumo diário para visualizar o corpo da mensagem.
                </p>
              )}
            </section>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
