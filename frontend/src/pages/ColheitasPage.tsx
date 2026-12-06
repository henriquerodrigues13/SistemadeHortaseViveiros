import { useMemo, useState } from "react";
import { PackageCheck, Plus } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { AnimatedNumber, usePrefersReducedMotion } from "@/components/motion/MotionPrimitives";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  DESTINO_COLHEITA_LABEL,
  UNIDADE_COLHEITA_LABEL,
} from "@/domain/labels";
import { formatDateBr, toIsoDate } from "@/domain/rules";
import {
  type DestinoColheita,
  DomainError,
  type SituacaoPlantio,
  type UnidadeColheita,
} from "@/domain/types";
import { useSemeia } from "@/services/store";

export function ColheitasPage() {
  const { db, visibleHortas, visiblePlantios, visibleColheitas, registerColheita } = useSemeia();
  const reducedMotion = usePrefersReducedMotion();

  const [hortaFiltro, setHortaFiltro] = useState("todas");
  const [unidadeGrafico, setUnidadeGrafico] = useState<UnidadeColheita>("macos");
  const [modalOpen, setModalOpen] = useState(false);

  const [plantioId, setPlantioId] = useState("");
  const [quantidade, setQuantidade] = useState("12");
  const [unidade, setUnidade] = useState<UnidadeColheita>("kg");
  const [dataColheita, setDataColheita] = useState(toIsoDate());
  const [destino, setDestino] = useState<DestinoColheita>("doacao_familias");
  const [situacaoResultante, setSituacaoResultante] = useState<SituacaoPlantio>("colhido_parcialmente");
  const [observacoes, setObservacoes] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [campoErro, setCampoErro] = useState<string | null>(null);

  const especieMap = useMemo(
    () => new Map((db?.especies ?? []).map((e) => [e.id, e])),
    [db?.especies],
  );
  const hortaMap = useMemo(
    () => new Map(visibleHortas.map((h) => [h.id, h])),
    [visibleHortas],
  );
  const plantioMap = useMemo(
    () => new Map(visiblePlantios.map((p) => [p.id, p])),
    [visiblePlantios],
  );

  const plantiosDisponiveis = useMemo(
    () => visiblePlantios.filter((p) => p.situacao !== "colhido"),
    [visiblePlantios],
  );

  const colheitasFiltradas = useMemo(
    () =>
      hortaFiltro === "todas"
        ? visibleColheitas
        : visibleColheitas.filter((c) => c.hortaId === hortaFiltro),
    [visibleColheitas, hortaFiltro],
  );

  const unidadesDisponiveis = useMemo(() => {
    const set = Array.from(new Set(colheitasFiltradas.map((c) => c.unidade)));
    return set.length > 0 ? set : (["kg", "macos"] as UnidadeColheita[]);
  }, [colheitasFiltradas]);

  const unidadeAtiva = unidadesDisponiveis.includes(unidadeGrafico)
    ? unidadeGrafico
    : unidadesDisponiveis[0];

  const resumoPorDestino = useMemo(() => {
    const mapa = new Map<string, { destino: string; registros: number; volume: number }>();
    for (const c of colheitasFiltradas.filter((item) => item.unidade === unidadeAtiva)) {
      const label = DESTINO_COLHEITA_LABEL[c.destino];
      const item = mapa.get(label) ?? { destino: label, registros: 0, volume: 0 };
      item.registros += 1;
      item.volume += c.quantidade;
      mapa.set(label, item);
    }
    return Array.from(mapa.values());
  }, [colheitasFiltradas, unidadeAtiva]);

  const abrirModal = () => {
    setPlantioId(plantiosDisponiveis[0]?.id ?? "");
    setQuantidade("10");
    setUnidade("kg");
    setDataColheita(toIsoDate());
    setDestino("doacao_familias");
    setSituacaoResultante("colhido_parcialmente");
    setObservacoes("");
    setErro(null);
    setCampoErro(null);
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErro(null);
    setCampoErro(null);
    try {
      registerColheita({
        plantioId: plantioId || plantiosDisponiveis[0]?.id || "",
        quantidade: Number(quantidade),
        unidade,
        dataColheita,
        destino,
        situacaoResultante,
        observacoes,
      });
      toast.success("Colheita registrada e situação do plantio atualizada.");
      setModalOpen(false);
    } catch (err) {
      if (err instanceof DomainError) {
        setErro(err.mensagem);
        setCampoErro(err.campo);
      } else {
        setErro("Não foi possível registrar a colheita.");
      }
    }
  };

  const plantioSelecionado = plantioMap.get(plantioId) ?? plantiosDisponiveis[0];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-foreground">
            Colheitas e Destinação Comunitária
          </h1>
          <p className="text-sm text-muted-foreground">
            Registro padronizado com quantidade, unidade, data válida e destino social (merenda, doação ou feira).
          </p>
        </div>

        <Button
          type="button"
          onClick={abrirModal}
          disabled={plantiosDisponiveis.length === 0}
          className="h-10 shrink-0"
        >
          <Plus data-icon="inline-start" />
          Registrar colheita
        </Button>
      </div>

      {/* Filtro e Resumo */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 rounded-xl border bg-card p-4 sm:p-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-semibold text-foreground">
              Produção por destino ({UNIDADE_COLHEITA_LABEL[unidadeAtiva]})
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <ToggleGroup
                type="single"
                value={unidadeAtiva}
                onValueChange={(v) => {
                  if (v) setUnidadeGrafico(v as UnidadeColheita);
                }}
                className="bg-surface-subtle rounded-lg p-0.5"
              >
                {unidadesDisponiveis.map((u) => (
                  <ToggleGroupItem key={u} value={u} className="text-xs px-2.5 h-7">
                    {UNIDADE_COLHEITA_LABEL[u]}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
              <Select value={hortaFiltro} onValueChange={setHortaFiltro}>
                <SelectTrigger className="w-48" aria-label="Filtrar colheitas por unidade">
                  <SelectValue placeholder="Todas as unidades" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="todas">Todas as unidades</SelectItem>
                    {visibleHortas.map((h) => (
                      <SelectItem key={h.id} value={h.id}>
                        {h.nome}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="h-56 w-full">
            {resumoPorDestino.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                Nenhuma colheita em {UNIDADE_COLHEITA_LABEL[unidadeAtiva]} para esta seleção.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={resumoPorDestino} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e4e7df" vertical={false} />
                  <XAxis dataKey="destino" tick={{ fontSize: 11, fill: "#4e5e53" }} axisLine={false} tickLine={false} />
                  <YAxis
                    width={74}
                    tick={{ fontSize: 11, fill: "#4e5e53" }}
                    axisLine={false}
                    tickLine={false}
                    unit={` ${UNIDADE_COLHEITA_LABEL[unidadeAtiva]}`}
                  />
                  <Tooltip
                    formatter={(val: number) => [
                      `${val} ${UNIDADE_COLHEITA_LABEL[unidadeAtiva]}`,
                      "Volume colhido",
                    ]}
                  />
                  <Bar
                    dataKey="volume"
                    name={`Volume (${UNIDADE_COLHEITA_LABEL[unidadeAtiva]})`}
                    fill="#b45309"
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

        <section className="lg:col-span-5 rounded-xl border bg-card p-4 sm:p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-foreground">
              Totais consolidados
            </h2>
            <PackageCheck className="size-4 text-[var(--harvest)]" aria-hidden="true" />
          </div>
          <div className="flex flex-col divide-y divide-border">
            {resumoPorDestino.map((r) => (
              <div key={r.destino} className="py-2.5 flex items-center justify-between text-sm">
                <div className="flex flex-col">
                  <span className="font-medium text-foreground">{r.destino}</span>
                  <span className="text-xs text-muted-foreground">{r.registros} entrega(s)</span>
                </div>
                <strong className="font-mono text-foreground tabular-nums">
                  <AnimatedNumber value={r.volume} decimals={Number.isInteger(r.volume) ? 0 : 1} />
                </strong>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Tabela Padronizada (RF18) */}
      <section className="rounded-xl border bg-card overflow-hidden">
        <Table>
          <TableHeader className="bg-surface-subtle/60">
            <TableRow>
              <TableHead>Data</TableHead>
              <TableHead>Espécie & Plantio</TableHead>
              <TableHead>Unidade</TableHead>
              <TableHead>Quantidade</TableHead>
              <TableHead>Destino</TableHead>
              <TableHead>Registrado por</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {colheitasFiltradas.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                  Nenhuma colheita registrada.
                </TableCell>
              </TableRow>
            ) : (
              colheitasFiltradas.map((c) => {
                const esp = especieMap.get(c.especieId);
                const horta = hortaMap.get(c.hortaId);
                const plt = plantioMap.get(c.plantioId);
                return (
                  <TableRow key={c.id}>
                    <TableCell className="font-mono text-xs">{formatDateBr(c.dataColheita)}</TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="font-semibold text-foreground">{esp?.nomePopular}</span>
                        <span className="text-xs text-muted-foreground font-mono">{plt?.codigo}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-sm">{horta?.nome}</TableCell>
                    <TableCell className="font-mono font-semibold tabular-nums">
                      {c.quantidade} {UNIDADE_COLHEITA_LABEL[c.unidade]}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="border-[var(--harvest-border)] bg-[var(--harvest-soft)] text-[var(--harvest)]">
                        {DESTINO_COLHEITA_LABEL[c.destino]}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {c.registradaPorNome}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </section>

      {/* Dialog Registrar Colheita (RF18, RF19, RF20) */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">Registrar colheita</DialogTitle>
            <DialogDescription>
              Informe a quantidade positiva, unidade, destino e a situação resultante do plantio.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {erro ? (
              <Alert variant="destructive">
                <AlertDescription>{erro}</AlertDescription>
              </Alert>
            ) : null}

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="col-plt">Plantio de origem</Label>
              <Select value={plantioId} onValueChange={setPlantioId}>
                <SelectTrigger id="col-plt">
                  <SelectValue placeholder="Selecione o plantio" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {plantiosDisponiveis.map((p) => {
                      const esp = especieMap.get(p.especieId);
                      const horta = hortaMap.get(p.hortaId);
                      return (
                        <SelectItem key={p.id} value={p.id}>
                          {p.codigo} · {esp?.nomePopular} ({horta?.nome})
                        </SelectItem>
                      );
                    })}
                  </SelectGroup>
                </SelectContent>
              </Select>
              {plantioSelecionado ? (
                <span className="text-xs text-muted-foreground">
                  Plantado em{" "}
                  <strong className="font-mono text-foreground">
                    {formatDateBr(plantioSelecionado.dataPlantio)}
                  </strong>{" "}
                  (a colheita não pode ser anterior a essa data).
                </span>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="col-qtd">Quantidade</Label>
                <Input
                  id="col-qtd"
                  type="number"
                  step="0.1"
                  required
                  aria-invalid={campoErro === "quantidade"}
                  value={quantidade}
                  onChange={(e) => setQuantidade(e.target.value)}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="col-un">Unidade</Label>
                <Select value={unidade} onValueChange={(v) => setUnidade(v as UnidadeColheita)}>
                  <SelectTrigger id="col-un">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="kg">Quilogramas (kg)</SelectItem>
                      <SelectItem value="macos">Maços</SelectItem>
                      <SelectItem value="unidades">Unidades</SelectItem>
                      <SelectItem value="caixas">Caixas</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="col-data">Data da colheita</Label>
                <Input
                  id="col-data"
                  type="date"
                  required
                  aria-invalid={campoErro === "dataColheita"}
                  value={dataColheita}
                  onChange={(e) => setDataColheita(e.target.value)}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="col-dest">Destino</Label>
                <Select value={destino} onValueChange={(v) => setDestino(v as DestinoColheita)}>
                  <SelectTrigger id="col-dest">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="consumo_comunitario">Consumo comunitário</SelectItem>
                      <SelectItem value="doacao_familias">Doação a famílias</SelectItem>
                      <SelectItem value="merenda_escolar">Merenda escolar</SelectItem>
                      <SelectItem value="feira_solidaria">Feira solidária</SelectItem>
                      <SelectItem value="banco_sementes">Banco de sementes</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="col-sit">Situação do plantio após colheita</Label>
              <Select
                value={situacaoResultante}
                onValueChange={(v) => setSituacaoResultante(v as SituacaoPlantio)}
              >
                <SelectTrigger id="col-sit">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="colhido_parcialmente">Colhido parcialmente</SelectItem>
                    <SelectItem value="colhido">Colhido integralmente (libera capacidade)</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="col-obs">Observações</Label>
              <Textarea
                id="col-obs"
                rows={2}
                value={observacoes}
                onChange={(e) => setObservacoes(e.target.value)}
                placeholder="Ex.: Lote entregue à cozinha comunitária"
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit">Salvar colheita</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
