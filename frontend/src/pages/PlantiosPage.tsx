import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { Calendar, History, Plus, Sprout, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PhenologyBar } from "@/components/domain/PhenologyBar";
import { EXPO_OUT, usePrefersReducedMotion } from "@/components/motion/MotionPrimitives";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SITUACAO_PLANTIO_LABEL } from "@/domain/labels";
import {
  calculateExpectedHarvestDate,
  formatDateBr,
  formatDateTimeBr,
  generateIrrigationTasks,
  isValidIsoDate,
  toIsoDate,
} from "@/domain/rules";
import { DomainError, type Plantio, type SituacaoPlantio } from "@/domain/types";
import { useSemeia } from "@/services/store";
import {
  useAgenda,
  useAlterarDataPlantio,
  useCriarPlantio,
  useEspecies,
  useExcluirPlantio,
  useHortas,
  useLotes,
} from "@/services/api/hooks";
import { percentualOcupacao } from "@/services/api/mappers/horta";

export function PlantiosPage() {
  const { visibleAuditoria } = useSemeia();
  const { data: hortas = [] } = useHortas();
  const { data: especiesTodas = [] } = useEspecies({ incluirInativas: true });
  const { data: lotes = [] } = useLotes();
  const { data: agenda } = useAgenda();
  const plantios = agenda?.plantios ?? [];
  const criarPlantioMutation = useCriarPlantio();
  const alterarDataMutation = useAlterarDataPlantio();
  const excluirPlantioMutation = useExcluirPlantio();

  const [hortaFiltro, setHortaFiltro] = useState("todas");
  const [situacaoFiltro, setSituacaoFiltro] = useState<"todas" | SituacaoPlantio>("todas");
  const reducedMotion = usePrefersReducedMotion();

  // Modal Novo Plantio
  const [novoOpen, setNovoOpen] = useState(false);
  const [hortaId, setHortaId] = useState("");
  const [especieId, setEspecieId] = useState("");
  const [dataPlantio, setDataPlantio] = useState(toIsoDate());
  const [quantidade, setQuantidade] = useState("40");
  const [loteOrigemId, setLoteOrigemId] = useState("nenhum");
  const [formErro, setFormErro] = useState<string | null>(null);
  const [campoErro, setCampoErro] = useState<string | null>(null);

  // Modal Alterar Data (RF15)
  const [editPlantio, setEditPlantio] = useState<Plantio | null>(null);
  const [novaData, setNovaData] = useState("");
  const [editErro, setEditErro] = useState<string | null>(null);

  // Modal Exclusão & Auditoria
  const [deleteTarget, setDeleteTarget] = useState<Plantio | null>(null);
  const [auditTarget, setAuditTarget] = useState<Plantio | null>(null);

  const especieMap = useMemo(
    () => new Map((especiesTodas ?? []).map((e) => [e.id, e])),
    [especiesTodas],
  );
  const hortaMap = useMemo(
    () => new Map(hortas.map((h) => [h.id, h])),
    [hortas],
  );
  const especiesAtivas = useMemo(
    () => (especiesTodas ?? []).filter((e) => e.ativa),
    [especiesTodas],
  );

  const plantiosFiltrados = useMemo(() => {
    return plantios.filter((p) => {
      if (hortaFiltro !== "todas" && p.hortaId !== hortaFiltro) return false;
      if (situacaoFiltro !== "todas" && p.situacao !== situacaoFiltro) return false;
      return true;
    });
  }, [plantios, hortaFiltro, situacaoFiltro]);

  const hortaSelecionada = hortaMap.get(hortaId) ?? hortas[0];
  const especieSelecionada = especieMap.get(especieId) ?? especiesAtivas[0];
  // Ocupação vem da API (ocupacao e capacidade_livre da horta).
  const usoHortaSelecionada = hortaSelecionada
    ? {
        ocupadas: hortaSelecionada.ocupacao ?? 0,
        livre: hortaSelecionada.capacidadeLivre ?? 0,
        percentual: percentualOcupacao(hortaSelecionada),
      }
    : null;

  const previewCalculo = useMemo(() => {
    if (!especieSelecionada || !isValidIsoDate(dataPlantio)) return null;
    const colheita = calculateExpectedHarvestDate(dataPlantio, especieSelecionada.cicloDias);
    const regas = generateIrrigationTasks(
      {
        id: "preview",
        hortaId: hortaSelecionada?.id ?? "",
        dataPlantio,
        dataColheitaPrevista: colheita,
      },
      especieSelecionada,
    );
    return { colheita, totalRegas: regas.length };
  }, [especieSelecionada, dataPlantio, hortaSelecionada]);

  const lotesCompatíveis = useMemo(() => {
    if (!especieSelecionada) return [];
    return lotes.filter(
      (l) => l.especieId === especieSelecionada.id && l.saldoAtual > 0,
    );
  }, [lotes, especieSelecionada]);

  const abrirNovo = () => {
    setHortaId(hortas[0]?.id ?? "");
    setEspecieId(especiesAtivas[0]?.id ?? "");
    setDataPlantio(toIsoDate());
    setQuantidade("40");
    setLoteOrigemId("nenhum");
    setFormErro(null);
    setCampoErro(null);
    setNovoOpen(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErro(null);
    setCampoErro(null);
    try {
      const novo = await criarPlantioMutation.mutateAsync({
        hortaId: hortaId || hortas[0]?.id || "",
        especieId: especieId || especiesAtivas[0]?.id || "",
        dataPlantio,
        quantidade: Number(quantidade),
        loteOrigemId: loteOrigemId !== "nenhum" ? loteOrigemId : undefined,
      });
      toast.success(
        `Plantio ${novo.codigo} registrado! Colheita prevista: ${formatDateBr(novo.dataColheitaPrevista)}.`,
      );
      setNovoOpen(false);
    } catch (err) {
      if (err instanceof DomainError) {
        setFormErro(err.mensagem);
        setCampoErro(err.campo);
      } else {
        setFormErro("Não foi possível registrar o plantio.");
      }
    }
  };

  const handleUpdateDate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editPlantio) return;
    setEditErro(null);
    try {
      const atualizado = await alterarDataMutation.mutateAsync({
        id: editPlantio.id,
        dataPlantio: novaData,
      });
      toast.success(
        `Data alterada! Nova colheita prevista: ${formatDateBr(atualizado.dataColheitaPrevista)} e cronograma recalculado.`,
      );
      setEditPlantio(null);
    } catch (err) {
      setEditErro(err instanceof DomainError ? err.mensagem : "Data inválida.");
    }
  };

  const novaColheitaPreview = useMemo(() => {
    if (!editPlantio || !isValidIsoDate(novaData)) return null;
    const esp = especieMap.get(editPlantio.especieId);
    if (!esp) return null;
    return calculateExpectedHarvestDate(novaData, esp.cicloDias);
  }, [editPlantio, novaData, especieMap]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-foreground">
            Plantios e Ocupação de Canteiros
          </h1>
          <p className="text-sm text-muted-foreground">
            Cada plantio calcula a previsão de colheita, gera o cronograma de rega e respeita a capacidade livre da horta.
          </p>
        </div>

        <Button type="button" onClick={abrirNovo} className="h-10 shrink-0">
          <Plus data-icon="inline-start" />
          Registrar plantio
        </Button>
      </div>

      {/* Filtros */}
      <div className="rounded-xl border bg-card p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Select value={hortaFiltro} onValueChange={setHortaFiltro}>
          <SelectTrigger aria-label="Filtrar por unidade">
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
          value={situacaoFiltro}
          onValueChange={(v) => setSituacaoFiltro(v as typeof situacaoFiltro)}
        >
          <SelectTrigger aria-label="Filtrar por situação">
            <SelectValue placeholder="Todas as situações" />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value="todas">Todas as situações</SelectItem>
              <SelectItem value="em_andamento">Em andamento</SelectItem>
              <SelectItem value="colhido_parcialmente">Colhido parcialmente</SelectItem>
              <SelectItem value="colhido">Colhido</SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>

        <div className="flex items-center justify-between rounded-md bg-surface-subtle/70 px-3 py-2 text-xs text-muted-foreground">
          <span>Plantios listados</span>
          <strong className="font-mono text-sm text-foreground tabular-nums">
            {plantiosFiltrados.length}
          </strong>
        </div>
      </div>

      {/* Lista com Faixa Fenológica Viva */}
      <div className="grid gap-4">
        {plantiosFiltrados.length === 0 ? (
          <div className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">
            Nenhum plantio encontrado para os filtros aplicados.
          </div>
        ) : (
          plantiosFiltrados.map((p, idx) => {
            const esp = especieMap.get(p.especieId);
            const horta = hortaMap.get(p.hortaId);
            return (
              <motion.article
                key={p.id}
                layout
                initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.28,
                  delay: reducedMotion ? 0 : Math.min(idx * 0.04, 0.2),
                  ease: EXPO_OUT,
                }}
                className="group rounded-xl border bg-card p-4 sm:p-5 flex flex-col gap-4 transition-colors duration-200 hover:border-primary/35"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    {esp ? (
                      <div className="size-12 rounded-lg overflow-hidden border shrink-0">
                        <img
                          src={esp.imagemUrl}
                          alt={esp.nomePopular}
                          className="size-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-110 motion-reduce:group-hover:scale-100"
                        />
                      </div>
                    ) : null}
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="font-display text-lg font-semibold text-foreground">
                          {esp?.nomePopular ?? "Espécie"}
                        </h2>
                        <Badge variant="outline" className="font-mono text-xs">
                          {p.codigo}
                        </Badge>
                        <Badge
                          variant={p.situacao === "colhido" ? "secondary" : "default"}
                          className="text-xs"
                        >
                          {SITUACAO_PLANTIO_LABEL[p.situacao]}
                        </Badge>
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {horta?.nome}{p.canteiro ? ` · ${p.canteiro}` : ""} ·{" "}
                        <strong className="font-mono text-foreground">{p.quantidade}</strong> plantas
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditPlantio(p);
                        setNovaData(p.dataPlantio);
                        setEditErro(null);
                      }}
                    >
                      <Calendar data-icon="inline-start" />
                      Alterar data
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setAuditTarget(p)}
                    >
                      <History data-icon="inline-start" />
                      Auditoria
                    </Button>
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                      aria-label={`Remover plantio ${p.codigo}`}
                      onClick={() => setDeleteTarget(p)}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </div>

                <PhenologyBar plantio={p} irrigacoes={agenda?.irrigacoes ?? []} />
              </motion.article>
            );
          })
        )}
      </div>

      {/* Dialog Novo Plantio (RF09, RF10, RF13, RNF08) */}
      <Dialog open={novoOpen} onOpenChange={setNovoOpen}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">Registrar novo plantio</DialogTitle>
            <DialogDescription>
              A data prevista de colheita e todas as tarefas de irrigação são geradas automaticamente.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreate} className="flex flex-col gap-4">
            {formErro ? (
              <Alert variant="destructive">
                <AlertDescription>{formErro}</AlertDescription>
              </Alert>
            ) : null}

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="plt-horta">Horta ou viveiro</Label>
              <Select value={hortaId} onValueChange={setHortaId}>
                <SelectTrigger id="plt-horta" aria-invalid={campoErro === "hortaId"}>
                  <SelectValue placeholder="Selecione a unidade" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {hortas.map((h) => (
                      <SelectItem key={h.id} value={h.id}>
                        {h.nome}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              {usoHortaSelecionada && hortaSelecionada ? (
                <div className="rounded-lg bg-surface-subtle p-2.5 flex flex-col gap-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Capacidade livre na unidade</span>
                    <strong className="font-mono text-foreground tabular-nums">
                      {usoHortaSelecionada.livre} de {hortaSelecionada.capacidadePlantas} plantas
                    </strong>
                  </div>
                  <Progress value={usoHortaSelecionada.percentual} className="h-1.5" />
                </div>
              ) : null}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="plt-esp">Espécie</Label>
                <Select value={especieId} onValueChange={setEspecieId}>
                  <SelectTrigger id="plt-esp">
                    <SelectValue placeholder="Selecione a espécie" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {especiesAtivas.map((e) => (
                        <SelectItem key={e.id} value={e.id}>
                          {e.nomePopular} ({e.cicloDias}d)
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>

            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="plt-data">Data do plantio</Label>
                <Input
                  id="plt-data"
                  type="date"
                  required
                  aria-invalid={campoErro === "dataPlantio"}
                  value={dataPlantio}
                  onChange={(e) => setDataPlantio(e.target.value)}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="plt-qtd">Quantidade de plantas</Label>
                <Input
                  id="plt-qtd"
                  type="number"
                  min={1}
                  required
                  aria-invalid={campoErro === "quantidade"}
                  value={quantidade}
                  onChange={(e) => setQuantidade(e.target.value)}
                />
              </div>
            </div>

            {lotesCompatíveis.length > 0 ? (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="plt-lote">Consumir mudas de lote do viveiro (opcional)</Label>
                <Select value={loteOrigemId} onValueChange={setLoteOrigemId}>
                  <SelectTrigger id="plt-lote">
                    <SelectValue placeholder="Plantio direto / sem lote" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="nenhum">Não vincular lote de viveiro</SelectItem>
                      {lotesCompatíveis.map((l) => (
                        <SelectItem key={l.id} value={l.id}>
                          {l.codigo} · saldo {l.saldoAtual} mudas
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            {previewCalculo ? (
              <div className="rounded-lg border bg-[var(--water-soft)]/50 border-[var(--water-border)] p-3 text-xs flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-foreground">
                  <Sprout className="size-4 text-primary" aria-hidden="true" />
                  Colheita prevista:{" "}
                  <strong className="font-mono">{formatDateBr(previewCalculo.colheita)}</strong>
                </span>
                <span className="font-mono font-semibold text-[var(--water)]">
                  {previewCalculo.totalRegas} regas geradas
                </span>
              </div>
            ) : null}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setNovoOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit">Salvar plantio</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Alterar Data (RF15) */}
      <Dialog open={!!editPlantio} onOpenChange={(o) => !o && setEditPlantio(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">
              Alterar data do plantio {editPlantio?.codigo}
            </DialogTitle>
            <DialogDescription>
              O sistema recalcula a colheita prevista e o cronograma de irrigação mantendo as regas já realizadas.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleUpdateDate} className="flex flex-col gap-4">
            {editErro ? (
              <Alert variant="destructive">
                <AlertDescription>{editErro}</AlertDescription>
              </Alert>
            ) : null}

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="edit-data-plt">Nova data de plantio</Label>
              <Input
                id="edit-data-plt"
                type="date"
                required
                value={novaData}
                onChange={(e) => setNovaData(e.target.value)}
              />
            </div>

            {novaColheitaPreview ? (
              <div className="rounded-lg bg-surface-subtle p-3 text-xs flex items-center justify-between">
                <span className="text-muted-foreground">Nova data prevista de colheita:</span>
                <strong className="font-mono text-sm text-foreground">
                  {formatDateBr(novaColheitaPreview)}
                </strong>
              </div>
            ) : null}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditPlantio(null)}>
                Cancelar
              </Button>
              <Button type="submit">Recalcular cronograma</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Auditoria Inline do Plantio (RNF06) */}
      <Dialog open={!!auditTarget} onOpenChange={(o) => !o && setAuditTarget(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-lg">
              Histórico de auditoria · {auditTarget?.codigo}
            </DialogTitle>
            <DialogDescription>
              Registros de criação, alterações e irrigações associadas a este plantio.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2 max-h-72 overflow-y-auto">
            {visibleAuditoria
              .filter(
                (a) =>
                  a.entidadeId === auditTarget?.id ||
                  (auditTarget && a.resumo.includes(auditTarget.codigo)),
              )
              .map((a) => (
                <div key={a.id} className="rounded-lg border p-3 text-xs flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <strong className="text-foreground">{a.usuarioNome}</strong>
                    <span className="font-mono text-muted-foreground">
                      {formatDateTimeBr(a.dataHora)}
                    </span>
                  </div>
                  <p className="text-muted-foreground">{a.resumo}</p>
                </div>
              ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Confirmação de Remoção */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover plantio {deleteTarget?.codigo}?</AlertDialogTitle>
            <AlertDialogDescription>
              Essa operação remove o plantio e suas tarefas pendentes de irrigação, mantendo registro na auditoria.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (deleteTarget) {
                  try {
                    await excluirPlantioMutation.mutateAsync(deleteTarget.id);
                    toast.success(`Plantio ${deleteTarget.codigo} removido.`);
                  } catch (err) {
                    toast.error(
                      err instanceof DomainError ? err.mensagem : "Não foi possível remover o plantio.",
                    );
                  }
                  setDeleteTarget(null);
                }
              }}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              Confirmar remoção
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
