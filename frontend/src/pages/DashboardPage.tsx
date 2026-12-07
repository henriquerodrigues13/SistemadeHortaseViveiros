import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Droplets,
  Leaf,
  Mail,
  PackageCheck,
  Plus,
  Sprout,
  Warehouse,
} from "lucide-react";
import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { PhenologyBar } from "@/components/domain/PhenologyBar";
import { UrgencyBadge } from "@/components/domain/UrgencyBadge";
import {
  AnimatedNumber,
  EXPO_OUT,
  OperationalRow,
  usePrefersReducedMotion,
} from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  SITUACAO_PLANTIO_LABEL,
  TIPO_UNIDADE_LABEL,
  UNIDADE_COLHEITA_LABEL,
} from "@/domain/labels";
import {
  diffDaysIso,
  formatDateBr,
  getIrrigationComputedStatus,
  toIsoDate,
} from "@/domain/rules";
import type { UnidadeColheita } from "@/domain/types";
import { useSemeia } from "@/services/store";
import { cn } from "@/lib/utils";
import { DomainError } from "@/domain/types";
import {
  useAgenda,
  useAlertas,
  useColheitas,
  useEspecies,
  useHortas,
  useLotes,
  useRealizarIrrigacao,
  useResumoColheitas,
} from "@/services/api/hooks";
import { percentualOcupacao } from "@/services/api/mappers/horta";

export function DashboardPage() {
  const { db, currentUser, visibleLogsEmail } = useSemeia();
  const { data: visibleHortas = [] } = useHortas();
  const { data: agenda } = useAgenda();
  const visiblePlantios = agenda?.plantios ?? [];
  const visibleIrrigacoes = agenda?.irrigacoes ?? [];
  const { data: visibleColheitas = [] } = useColheitas();
  const { data: visibleLotes = [] } = useLotes();
  const { data: urgentAlerts = [] } = useAlertas();
  const { data: especiesApi = [] } = useEspecies({ incluirInativas: true });
  const { data: resumoColheitas = [] } = useResumoColheitas();
  const realizarIrrigacaoMutation = useRealizarIrrigacao();

  const [hortaFiltro, setHortaFiltro] = useState<string>("todas");
  const [unidadeGrafico, setUnidadeGrafico] = useState<UnidadeColheita>("macos");
  const reducedMotion = usePrefersReducedMotion();

  const todayIso = toIsoDate();
  const rawDate = new Date().toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
  const dataHojeExtenso = rawDate.charAt(0).toUpperCase() + rawDate.slice(1);

  const hortasEscopo = useMemo(
    () =>
      hortaFiltro === "todas"
        ? visibleHortas
        : visibleHortas.filter((h) => h.id === hortaFiltro),
    [visibleHortas, hortaFiltro],
  );

  const plantiosEscopo = useMemo(
    () =>
      hortaFiltro === "todas"
        ? visiblePlantios
        : visiblePlantios.filter((p) => p.hortaId === hortaFiltro),
    [visiblePlantios, hortaFiltro],
  );

  const irrigacoesEscopo = useMemo(
    () =>
      hortaFiltro === "todas"
        ? visibleIrrigacoes
        : visibleIrrigacoes.filter((i) => i.hortaId === hortaFiltro),
    [visibleIrrigacoes, hortaFiltro],
  );

  const alertasEscopo = useMemo(
    () =>
      hortaFiltro === "todas"
        ? urgentAlerts
        : urgentAlerts.filter((a) => a.hortaId === hortaFiltro),
    [urgentAlerts, hortaFiltro],
  );

  const especieMap = useMemo(
    () => new Map(especiesApi.map((e) => [e.id, e])),
    [especiesApi],
  );
  const hortaMap = useMemo(
    () => new Map(visibleHortas.map((h) => [h.id, h])),
    [visibleHortas],
  );

  const ocupacao = useMemo(() => {
    const capTotal = hortasEscopo.reduce((acc, h) => acc + h.capacidadePlantas, 0);
    const usadas = hortasEscopo.reduce(
      (acc, h) => acc + (h.ocupacao ?? 0),
      0,
    );
    const percentual = capTotal > 0 ? Math.round((usadas / capTotal) * 100) : 0;
    return { usadas, capTotal, livre: Math.max(0, capTotal - usadas), percentual };
  }, [hortasEscopo, visiblePlantios]);

  // Próximas irrigações programadas além da janela urgente de 1 dia (sem duplicar os alertas prioritários)
  const proximasRegas = useMemo(() => {
    const antecedencia = db?.configuracao.alertaAntecedenciaDias ?? 1;
    return irrigacoesEscopo
      .filter((i) => i.status === "pendente" && diffDaysIso(i.dataPrevista, todayIso) > antecedencia)
      .map((i) => {
        const plantio = plantiosEscopo.find((p) => p.id === i.plantioId);
        return {
          irrigacao: i,
          plantio,
          especie: plantio ? especieMap.get(plantio.especieId) : undefined,
          horta: hortaMap.get(i.hortaId),
          diasFaltantes: diffDaysIso(i.dataPrevista, todayIso),
        };
      })
      .filter((item) => item.plantio && item.plantio.situacao !== "colhido")
      .sort((a, b) => a.irrigacao.dataPrevista.localeCompare(b.irrigacao.dataPrevista))
      .slice(0, 6);
  }, [db?.configuracao.alertaAntecedenciaDias, irrigacoesEscopo, plantiosEscopo, especieMap, hortaMap, todayIso]);

  const regasAtrasadas = irrigacoesEscopo.filter(
    (i) => getIrrigationComputedStatus(i, todayIso) === "atrasada",
  ).length;
  const regasHoje = irrigacoesEscopo.filter(
    (i) => i.status === "pendente" && i.dataPrevista === todayIso,
  ).length;

  const saldoMudas = useMemo(
    () => visibleLotes.reduce((acc, l) => acc + l.saldoAtual, 0),
    [visibleLotes],
  );

  const unidadesDisponiveisGrafico = useMemo(() => {
    const colheitasFiltro =
      hortaFiltro === "todas"
        ? visibleColheitas
        : visibleColheitas.filter((c) => c.hortaId === hortaFiltro);
    const presentes = Array.from(new Set(colheitasFiltro.map((c) => c.unidade)));
    return presentes.length > 0 ? presentes : (["kg", "macos"] as UnidadeColheita[]);
  }, [visibleColheitas, hortaFiltro]);

  const unidadeAtivaGrafico = unidadesDisponiveisGrafico.includes(unidadeGrafico)
    ? unidadeGrafico
    : unidadesDisponiveisGrafico[0];

  // Dados para gráfico de produção colhida separados estritamente por unidade (sem misturar kg e maços)
  const producaoChartData = useMemo(() => {
    const colheitasFiltro = (
      hortaFiltro === "todas"
        ? visibleColheitas
        : visibleColheitas.filter((c) => c.hortaId === hortaFiltro)
    ).filter((c) => c.unidade === unidadeAtivaGrafico);

    const porEspecie = new Map<string, { nome: string; total: number }>();
    for (const c of colheitasFiltro) {
      const esp = especieMap.get(c.especieId);
      const nome = esp?.nomePopular ?? "Espécie";
      const prev = porEspecie.get(nome) ?? { nome, total: 0 };
      prev.total += c.quantidade;
      porEspecie.set(nome, prev);
    }
    return Array.from(porEspecie.values());
  }, [visibleColheitas, hortaFiltro, especieMap, unidadeAtivaGrafico]);

  const plantiosAtivos = useMemo(
    () => plantiosEscopo.filter((p) => p.situacao !== "colhido"),
    [plantiosEscopo],
  );

  const handleRegaRapida = async (irrigacaoId: string, especieNome: string) => {
    try {
      await realizarIrrigacaoMutation.mutateAsync(irrigacaoId);
      toast.success(`Irrigação de ${especieNome} registrada e auditada.`);
    } catch (err) {
      toast.error(err instanceof DomainError ? err.mensagem : "Não foi possível registrar a rega.");
    }
  };

  if (!currentUser || !db) return null;

  const isGestor = currentUser.perfil !== "responsavel";

  return (
    <div className="flex flex-col gap-6">
      {/* Cabeçalho Operacional */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-foreground">
            Bancada de Campo · {currentUser.nome.split(" ")[0]}
          </h1>
          <p className="text-sm text-muted-foreground">
            {dataHojeExtenso} — acompanhe regas críticas, ocupação dos canteiros e colheitas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {visibleHortas.length > 1 ? (
            <Select value={hortaFiltro} onValueChange={setHortaFiltro}>
              <SelectTrigger className="w-full sm:w-[240px] bg-card h-10" aria-label="Filtrar por unidade">
                <SelectValue placeholder="Todas as unidades" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="todas">Todas as unidades ({visibleHortas.length})</SelectItem>
                  {visibleHortas.map((h) => (
                    <SelectItem key={h.id} value={h.id}>
                      {h.nome}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          ) : null}

          <Button asChild className="h-10">
            <Link to="/plantios">
              <Plus data-icon="inline-start" />
              Novo plantio
            </Link>
          </Button>

          {isGestor ? (
            <Button asChild variant="outline" className="h-10 bg-card">
              <Link to="/especies">
                <Leaf data-icon="inline-start" />
                Espécies
              </Link>
            </Button>
          ) : null}
        </div>
      </div>

      {/* 1. Alertas Prioritários no topo do primeiro viewport (THESIS / FIRST VIEWPORT) — linhas planas sem caixas aninhadas */}
      <section className="rounded-xl border bg-card overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <h2 className="font-display text-lg font-semibold text-foreground">
              Alertas prioritários (até 1 dia)
            </h2>
            <Badge variant={regasAtrasadas > 0 ? "destructive" : "secondary"} className="font-mono tabular-nums">
              {alertasEscopo.length}
            </Badge>
          </div>
          <Button asChild variant="ghost" size="sm">
            <Link to="/alertas">
              Ver todos e e-mails
              <ArrowRight data-icon="inline-end" />
            </Link>
          </Button>
        </div>

        {alertasEscopo.length === 0 ? (
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: EXPO_OUT }}
            className="bg-[var(--success-soft)] px-4 sm:px-5 py-4 flex items-center gap-3 text-sm text-[var(--success)]"
          >
            <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
            <span>Tudo em dia! Não há irrigações ou colheitas vencidas ou previstas para as próximas 24 horas.</span>
          </motion.div>
        ) : (
          <div className="divide-y divide-border overflow-hidden">
            <AnimatePresence initial={false}>
              {alertasEscopo.slice(0, 5).map((alerta) => (
                <OperationalRow
                  key={alerta.id}
                  className={cn(
                    "px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors duration-200 hover:bg-surface-subtle/35",
                    alerta.urgencia === "atrasado" && "bg-[var(--destructive-soft)]/45 hover:bg-[var(--destructive-soft)]/60",
                  )}
                >
                  <div className="flex flex-col gap-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <UrgencyBadge urgencia={alerta.urgencia} texto={alerta.textoUrgencia} />
                      <span className="text-sm font-semibold text-foreground">
                        {alerta.especieNome}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {alerta.hortaNome}{alerta.canteiro ? ` · ${alerta.canteiro}` : ""}
                      </span>
                    </div>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      Data prevista:{" "}
                      <strong className="font-mono text-foreground">{formatDateBr(alerta.dataPrevista)}</strong>
                    </span>
                  </div>

                  {alerta.tipo === "irrigacao" && alerta.irrigacaoId ? (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleRegaRapida(alerta.irrigacaoId!, alerta.especieNome)}
                      className="min-h-11 sm:min-h-9 shrink-0 bg-[var(--water)] hover:bg-[var(--water)]/90 text-white"
                    >
                      <Droplets data-icon="inline-start" />
                      Registrar rega
                    </Button>
                  ) : (
                    <Button asChild size="sm" variant="outline" className="min-h-11 sm:min-h-9 shrink-0 bg-card">
                      <Link to="/colheitas">
                        <PackageCheck data-icon="inline-start" />
                        Registrar colheita
                      </Link>
                    </Button>
                  )}
                </OperationalRow>
              ))}
            </AnimatePresence>
          </div>
        )}
      </section>

      {/* 2. Bancada de Telemetria Assimétrica (Capacidade à esquerda + 3 linhas operacionais à direita) */}
      <section
        aria-label="Resumo operacional das unidades"
        className="rounded-xl border bg-card grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-border"
      >
        <div className="lg:col-span-5 p-4 sm:p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>Capacidade total ocupada</span>
            <AnimatedNumber
              value={ocupacao.percentual}
              suffix="%"
              className="font-mono text-sm font-semibold text-foreground"
            />
          </div>
          <div className="flex items-baseline gap-2 tabular-nums">
            <AnimatedNumber
              value={ocupacao.usadas}
              className="font-display text-3xl font-semibold text-foreground"
            />
            <span className="text-sm text-muted-foreground">de {ocupacao.capTotal} plantas</span>
          </div>
          <Progress value={ocupacao.percentual} className="h-2.5" />
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="tabular-nums">{ocupacao.livre} vagas disponíveis</span>
            <Link to="/hortas" className="font-semibold text-primary hover:underline">
              Ver unidades
            </Link>
          </div>
        </div>

        <div className="lg:col-span-7 divide-y divide-border">
          <div className="px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <Droplets className="size-4 text-[var(--water)] shrink-0" aria-hidden="true" />
              <div className="flex flex-col">
                <span className="text-sm font-semibold text-foreground tabular-nums">
                  <AnimatedNumber value={regasAtrasadas + regasHoje} /> rega(s) em foco agora
                </span>
                <span className="text-xs text-muted-foreground">
                  {regasAtrasadas > 0 ? (
                    <strong className="text-destructive">{regasAtrasadas} atrasada(s)</strong>
                  ) : (
                    "Sem atrasos"
                  )}
                  {" · "}
                  {regasHoje} prevista(s) para hoje
                </span>
              </div>
            </div>
            <Link
              to="/cronograma"
              className="group text-xs font-semibold text-[var(--water)] hover:underline inline-flex items-center gap-1"
            >
              Cronograma completo
              <ArrowRight className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:group-hover:translate-x-0" aria-hidden="true" />
            </Link>
          </div>

          <div className="px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <Sprout className="size-4 text-primary shrink-0" aria-hidden="true" />
              <div className="flex flex-col">
                <span className="text-sm font-semibold text-foreground tabular-nums">
                  <AnimatedNumber value={plantiosAtivos.length} /> canteiro(s) em andamento
                </span>
                <span className="text-xs text-muted-foreground">
                  {resumoColheitas.reduce((acc, r) => acc + r.quantidade_colheitas, 0)} registro(s) padronizado(s) de colheita
                </span>
              </div>
            </div>
            <Link
              to="/colheitas"
              className="group text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
            >
              Registrar colheita
              <ArrowRight className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:group-hover:translate-x-0" aria-hidden="true" />
            </Link>
          </div>

          <div className="px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <Warehouse className="size-4 text-[var(--harvest)] shrink-0" aria-hidden="true" />
              <div className="flex flex-col">
                <span className="text-sm font-semibold text-foreground tabular-nums">
                  <AnimatedNumber value={saldoMudas} /> mudas prontas em viveiro
                </span>
                <span className="text-xs text-muted-foreground">
                  Distribuídas em {visibleLotes.length} lote(s) ativo(s)
                </span>
              </div>
            </div>
            <Link
              to="/viveiro"
              className="group text-xs font-semibold text-[var(--harvest)] hover:underline inline-flex items-center gap-1"
            >
              Gerenciar mudas
              <ArrowRight className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:group-hover:translate-x-0" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {/* 3. Workspace Assimétrico 2 Colunas */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Coluna Esquerda (7 cols): Canteiros Ativos (linhas divisórias sem bordas aninhadas) + Gráfico por unidade */}
        <div className="xl:col-span-7 flex flex-col gap-6">
          <section className="rounded-xl border bg-card overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-foreground">
                Canteiros ativos e ritmo fenológico
              </h2>
              <Button asChild variant="outline" size="sm">
                <Link to="/plantios">Gerenciar plantios</Link>
              </Button>
            </div>

            <div className="divide-y divide-border">
              {plantiosAtivos.slice(0, 4).map((p, idx) => {
                const esp = especieMap.get(p.especieId);
                const horta = hortaMap.get(p.hortaId);
                return (
                  <motion.div
                    key={p.id}
                    initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.28,
                      delay: reducedMotion ? 0 : Math.min(idx * 0.045, 0.18),
                      ease: EXPO_OUT,
                    }}
                    className="group p-4 sm:px-5 flex flex-col gap-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        {esp ? (
                          <div className="size-10 rounded-md overflow-hidden border shrink-0">
                            <img
                              src={esp.imagemUrl}
                              alt={esp.nomePopular}
                              className="size-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-110 motion-reduce:group-hover:scale-100"
                            />
                          </div>
                        ) : null}
                        <div className="flex flex-col min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-semibold text-foreground">
                              {esp?.nomePopular ?? "Espécie"}
                            </span>
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {p.codigo}
                            </span>
                          </div>
                          <span className="text-xs text-muted-foreground">
                            {horta?.nome}{p.canteiro ? ` · ${p.canteiro}` : ""} · {p.quantidade} plantas
                          </span>
                        </div>
                      </div>
                      <Badge variant="secondary" className="text-xs">
                        {SITUACAO_PLANTIO_LABEL[p.situacao]}
                      </Badge>
                    </div>

                    <PhenologyBar plantio={p} irrigacoes={visibleIrrigacoes} />
                  </motion.div>
                );
              })}
            </div>
          </section>

          <section className="rounded-xl border bg-card p-4 sm:p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-col">
                <h2 className="font-display text-lg font-semibold text-foreground">
                  Volume colhido por espécie ({UNIDADE_COLHEITA_LABEL[unidadeAtivaGrafico]})
                </h2>
                <span className="text-xs text-muted-foreground">
                  Comparativo separado por unidade de medida
                </span>
              </div>

              <div className="flex items-center gap-2">
                <ToggleGroup
                  type="single"
                  value={unidadeAtivaGrafico}
                  onValueChange={(v) => {
                    if (v) setUnidadeGrafico(v as UnidadeColheita);
                  }}
                  className="bg-surface-subtle rounded-lg p-0.5"
                >
                  {unidadesDisponiveisGrafico.map((u) => (
                    <ToggleGroupItem key={u} value={u} className="text-xs px-2.5 h-7">
                      {UNIDADE_COLHEITA_LABEL[u]}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </div>
            </div>

            <div className="h-56 w-full">
              {producaoChartData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                  Nenhuma colheita em {UNIDADE_COLHEITA_LABEL[unidadeAtivaGrafico]} no filtro atual.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={producaoChartData} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e4e7df" vertical={false} />
                    <XAxis dataKey="nome" tick={{ fontSize: 12, fill: "#4e5e53" }} axisLine={false} tickLine={false} />
                    <YAxis
                      width={74}
                      tick={{ fontSize: 12, fill: "#4e5e53" }}
                      axisLine={false}
                      tickLine={false}
                      unit={` ${UNIDADE_COLHEITA_LABEL[unidadeAtivaGrafico]}`}
                    />
                    <Tooltip
                      formatter={(val: number) => [
                        `${val} ${UNIDADE_COLHEITA_LABEL[unidadeAtivaGrafico]}`,
                        "Total colhido",
                      ]}
                      contentStyle={{
                        backgroundColor: "#ffffff",
                        borderColor: "#dde2d9",
                        borderRadius: "8px",
                        fontSize: "12px",
                      }}
                    />
                    <Bar
                      dataKey="total"
                      name={`Total (${UNIDADE_COLHEITA_LABEL[unidadeAtivaGrafico]})`}
                      fill="#1b5e3a"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={48}
                      isAnimationActive={!reducedMotion}
                      animationDuration={360}
                      animationEasing="ease-out"
                    />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </section>
        </div>

        {/* Coluna Direita (5 cols): Próximas Irrigações Programadas (sem duplicar Alertas) + Unidades & E-mail */}
        <div className="xl:col-span-5 flex flex-col gap-6">
          <section className="rounded-xl border bg-card overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-foreground">
                Próximas regas programadas
              </h2>
              <CalendarClock className="size-4 text-[var(--water)]" aria-hidden="true" />
            </div>

            {proximasRegas.length === 0 ? (
              <p className="text-sm text-muted-foreground p-4 sm:p-5">
                Não há irrigações futuras programadas além da janela de 24 horas.
              </p>
            ) : (
              <div className="divide-y divide-border overflow-hidden">
                <AnimatePresence initial={false}>
                  {proximasRegas.map(({ irrigacao, plantio, especie, horta, diasFaltantes }) => (
                    <OperationalRow
                      key={irrigacao.id}
                      className="px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors duration-200 hover:bg-surface-subtle/35"
                    >
                      <div className="flex flex-col gap-1 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-foreground">
                            {especie?.nomePopular}
                          </span>
                          <Badge
                            variant="outline"
                            className="gap-1 text-[11px] border-[var(--water-border)] bg-[var(--water-soft)] text-[var(--water)]"
                          >
                            <CalendarClock className="size-3" aria-hidden="true" />
                            Em {diasFaltantes} dias
                          </Badge>
                        </div>
                        <span className="text-xs text-muted-foreground">
                          {horta?.nome}{plantio?.canteiro ? ` · ${plantio.canteiro}` : ""} ·{" "}
                          <span className="font-mono text-foreground">{formatDateBr(irrigacao.dataPrevista)}</span>
                        </span>
                      </div>

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleRegaRapida(irrigacao.id, especie?.nomePopular ?? "plantio")}
                        className="min-h-11 sm:min-h-8 shrink-0 border-[var(--water-border)] text-[var(--water)] hover:bg-[var(--water-soft)]"
                      >
                        <Droplets data-icon="inline-start" />
                        Antecipar
                      </Button>
                    </OperationalRow>
                  ))}
                </AnimatePresence>
              </div>
            )}
          </section>

          <section className="rounded-xl border bg-card overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-foreground">
                Unidades e notificações diárias
              </h2>
              <Mail className="size-4 text-muted-foreground" aria-hidden="true" />
            </div>

            <div className="divide-y divide-border">
              {hortasEscopo.map((h) => {
                // Ocupação vem da API (ocupacao e capacidade_livre da horta).
                const cap = {
                  ocupadas: h.ocupacao ?? 0,
                  livre: h.capacidadeLivre ?? 0,
                  percentual: percentualOcupacao(h),
                };
                const ultimoEmail = visibleLogsEmail.find((l) => l.hortaId === h.id);
                return (
                  <div key={h.id} className="px-4 sm:px-5 py-3.5 flex flex-col gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-foreground">
                        {h.nome}
                      </span>
                      <Badge variant="outline" className="text-[11px] shrink-0">
                        {TIPO_UNIDADE_LABEL[h.tipoUnidade]}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
                      <span>
                        {cap.ocupadas}/{h.capacidadePlantas} plantas ({cap.percentual}%)
                      </span>
                      <span>
                        E-mail diário:{" "}
                        <strong className="text-foreground">
                          {h.notificacaoEmailAtiva ? "Ativo" : "Inativo"}
                        </strong>
                      </span>
                    </div>
                    {ultimoEmail ? (
                      <div className="text-[11px] text-muted-foreground">
                        Último resumo:{" "}
                        <span
                          className={cn(
                            "font-semibold",
                            ultimoEmail.status === "enviado"
                              ? "text-[var(--success)]"
                              : "text-destructive",
                          )}
                        >
                          {ultimoEmail.status === "enviado"
                            ? "Entregue"
                            : `Retentativa ${ultimoEmail.tentativas}/${ultimoEmail.maxTentativas} (15 min)`}
                        </span>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
