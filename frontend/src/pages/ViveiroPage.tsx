import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { ArrowDownToLine, Info, Plus, Warehouse } from "lucide-react";
import { AnimatedNumber, EXPO_OUT, usePrefersReducedMotion } from "@/components/motion/MotionPrimitives";
import { toast } from "sonner";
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
import { Progress } from "@/components/ui/progress";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDateBr, toIsoDate } from "@/domain/format";
import { DomainError, type LoteMudas } from "@/domain/types";
import {
  useCriarLote,
  useEspecies,
  useHortas,
  useLotes,
  useMovimentacoes,
  useRegistrarDoacao,
} from "@/services/api/hooks";

/** Mensagem da API como veio (ela já traz o saldo disponível quando o estoque é excedido). */
function mensagemDeErro(err: unknown, padrao: string): string {
  return err instanceof DomainError && err.mensagem ? err.mensagem : padrao;
}

/** Campo da API apontado pelo erro, para destacar o controle certo. */
function campoDeErro(err: unknown): string | null {
  return err instanceof DomainError ? err.campo : null;
}

export function ViveiroPage() {
  const reducedMotion = usePrefersReducedMotion();
  const { data: hortas = [] } = useHortas();
  const { data: especiesTodas = [] } = useEspecies({ incluirInativas: true });
  const { data: visibleLotes = [], error: erroLotes } = useLotes();
  const { data: visibleMovimentacoes = [] } = useMovimentacoes();
  const criarLoteMutation = useCriarLote();
  const doacaoMutation = useRegistrarDoacao();

  const viveiros = useMemo(
    () => hortas.filter((h) => h.tipoUnidade === "viveiro"),
    [hortas],
  );
  const especiesAtivas = useMemo(
    () => especiesTodas.filter((e) => e.ativa),
    [especiesTodas],
  );
  const especieMap = useMemo(
    () => new Map(especiesTodas.map((e) => [e.id, e])),
    [especiesTodas],
  );
  const hortaMap = useMemo(
    () => new Map(hortas.map((h) => [h.id, h])),
    [hortas],
  );

  // Novo Lote (RF22). Observações não existem na API (plano, seção 3.5).
  const [novoOpen, setNovoOpen] = useState(false);
  const [viveiroId, setViveiroId] = useState("");
  const [especieId, setEspecieId] = useState("");
  const [qtdInicial, setQtdInicial] = useState("150");
  const [dataProducao, setDataProducao] = useState(toIsoDate());
  const [erroLote, setErroLote] = useState<string | null>(null);
  const [campoLote, setCampoLote] = useState<string | null>(null);

  // Doação (RF23, RF24, RNF11). Só doação: a API não baixa lote para plantio por aqui.
  const [baixaLote, setBaixaLote] = useState<LoteMudas | null>(null);
  const [qtdBaixa, setQtdBaixa] = useState("20");
  const [destinatario, setDestinatario] = useState("");
  const [dataMov, setDataMov] = useState(toIsoDate());
  const [erroBaixa, setErroBaixa] = useState<string | null>(null);
  const [campoBaixa, setCampoBaixa] = useState<string | null>(null);

  // Saldo atualizado: o lote aberto é relido da lista após cada operação.
  const loteBaixa = baixaLote
    ? (visibleLotes.find((l) => l.id === baixaLote.id) ?? baixaLote)
    : null;

  const abrirNovoLote = () => {
    setViveiroId(viveiros[0]?.id ?? "");
    setEspecieId(especiesAtivas[0]?.id ?? "");
    setQtdInicial("120");
    setDataProducao(toIsoDate());
    setErroLote(null);
    setCampoLote(null);
    setNovoOpen(true);
  };

  const handleCreateLote = async (e: React.FormEvent) => {
    e.preventDefault();
    setErroLote(null);
    setCampoLote(null);
    try {
      const novo = await criarLoteMutation.mutateAsync({
        viveiroId: viveiroId || viveiros[0]?.id || "",
        especieId: especieId || especiesAtivas[0]?.id || "",
        quantidade: Number(qtdInicial),
        dataProducao,
      });
      toast.success(`Lote ${novo.codigo} cadastrado com ${novo.quantidadeInicial} mudas!`);
      setNovoOpen(false);
    } catch (err) {
      setErroLote(mensagemDeErro(err, "Erro ao cadastrar lote."));
      setCampoLote(campoDeErro(err));
    }
  };

  const abrirBaixa = (lote: LoteMudas) => {
    setBaixaLote(lote);
    setQtdBaixa("20");
    setDestinatario("");
    setDataMov(toIsoDate());
    setErroBaixa(null);
    setCampoBaixa(null);
  };

  const handleBaixa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!baixaLote) return;
    setErroBaixa(null);
    setCampoBaixa(null);
    try {
      await doacaoMutation.mutateAsync({
        loteId: baixaLote.id,
        form: {
          quantidade: Number(qtdBaixa),
          destinatario,
          data: dataMov,
        },
      });
      toast.success("Doação de mudas registrada e estoque atualizado.");
      setBaixaLote(null);
    } catch (err) {
      setErroBaixa(mensagemDeErro(err, "Erro ao registrar doação."));
      setCampoBaixa(campoDeErro(err));
    }
  };

  const totalMudasDisponiveis = visibleLotes.reduce((acc, l) => acc + l.saldoAtual, 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-foreground">
            Viveiro e Controle de Mudas
          </h1>
          <p className="text-sm text-muted-foreground">
            Lotes de mudas exclusivos de unidades classificadas como viveiro, com proteção contra saldo negativo.
          </p>
        </div>

        <Button
          type="button"
          onClick={abrirNovoLote}
          disabled={viveiros.length === 0}
          className="h-10 shrink-0"
        >
          <Plus data-icon="inline-start" />
          Novo lote de mudas
        </Button>
      </div>

      {/* Faixa editorial com foto do viveiro */}
      <section className="group rounded-xl border bg-card overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-5 h-48 lg:h-auto overflow-hidden">
          <img
            src="/images/viveiro-mudas.jpg"
            alt="Bandejas de mudas no viveiro comunitário"
            className="w-full h-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03] motion-reduce:group-hover:scale-100"
          />
        </div>
        <div className="lg:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2">
              <Warehouse className="size-4 text-[var(--harvest)]" aria-hidden="true" />
              <h2 className="font-display text-xl font-semibold text-foreground">
                Estoque vivo em viveiros
              </h2>
            </div>
            <p className="text-sm text-muted-foreground">
              {viveiros.length > 0
                ? `${viveiros.length} unidade(s) classificada(s) como Viveiro no seu escopo, somando ${totalMudasDisponiveis} mudas disponíveis para plantio ou doação.`
                : "Nenhuma unidade no seu escopo está classificada como Viveiro. Cadastre uma unidade como 'Viveiro de Mudas' em Hortas & Viveiros."}
            </p>
          </div>

          {viveiros.length === 0 ? (
            <Alert>
              <Info className="size-4" />
              <AlertDescription className="text-xs">
                <p>
                  Somente unidades do tipo <strong>Viveiro de Mudas</strong> podem cadastrar lotes de mudas.
                </p>
              </AlertDescription>
            </Alert>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-lg bg-surface-subtle/70 p-3">
                <span className="text-muted-foreground">Lotes ativos</span>
                <div className="font-display text-2xl font-semibold text-foreground tabular-nums mt-0.5">
                  <AnimatedNumber value={visibleLotes.length} />
                </div>
              </div>
              <div className="rounded-lg bg-surface-subtle/70 p-3">
                <span className="text-muted-foreground">Saldo disponível</span>
                <div className="font-display text-2xl font-semibold text-foreground tabular-nums mt-0.5">
                  <AnimatedNumber value={totalMudasDisponiveis} />
                </div>
              </div>
              <div className="rounded-lg bg-surface-subtle/70 p-3 col-span-2 sm:col-span-1">
                <span className="text-muted-foreground">Movimentações</span>
                <div className="font-display text-2xl font-semibold text-foreground tabular-nums mt-0.5">
                  <AnimatedNumber value={visibleMovimentacoes.length} />
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {erroLotes ? (
        <Alert variant="destructive">
          <AlertDescription>{erroLotes.message}</AlertDescription>
        </Alert>
      ) : null}

      <Tabs defaultValue="lotes" className="flex flex-col gap-4">
        <TabsList className="self-start max-w-full flex-wrap h-auto">
          <TabsTrigger value="lotes">Lotes de Mudas ({visibleLotes.length})</TabsTrigger>
          <TabsTrigger value="movimentacoes">
            Movimentações ({visibleMovimentacoes.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="lotes" className="mt-0">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleLotes.length === 0 ? (
              <div className="md:col-span-2 rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">
                Nenhum lote de mudas cadastrado para os viveiros do seu escopo.
              </div>
            ) : (
              visibleLotes.map((lote, idx) => {
                const esp = especieMap.get(lote.especieId);
                const viv = hortaMap.get(lote.viveiroId);
                const pctRestante =
                  lote.quantidadeInicial > 0
                    ? Math.round((lote.saldoAtual / lote.quantidadeInicial) * 100)
                    : 0;
                return (
                  <motion.article
                    key={lote.id}
                    initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.28,
                      delay: reducedMotion ? 0 : Math.min(idx * 0.045, 0.18),
                      ease: EXPO_OUT,
                    }}
                    className="group rounded-xl border bg-card p-4 sm:p-5 flex flex-col gap-4 transition-colors duration-200 hover:border-primary/35"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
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
                            <h3 className="font-display text-lg font-semibold text-foreground">
                              {esp?.nomePopular}
                            </h3>
                            <Badge variant="outline" className="font-mono text-xs">
                              {lote.codigo}
                            </Badge>
                          </div>
                          <span className="text-xs text-muted-foreground">
                            {viv?.nome} · Produção em{" "}
                            <strong className="font-mono text-foreground">
                              {formatDateBr(lote.dataProducao)}
                            </strong>
                          </span>
                        </div>
                      </div>

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={lote.saldoAtual <= 0}
                        onClick={() => abrirBaixa(lote)}
                      >
                        <ArrowDownToLine data-icon="inline-start" />
                        Destinar / Doar
                      </Button>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between text-xs tabular-nums">
                        <span className="text-muted-foreground">
                          Saldo atual:{" "}
                          <strong className="font-mono text-sm text-foreground">
                            {lote.saldoAtual}
                          </strong>{" "}
                          de {lote.quantidadeInicial} mudas
                        </span>
                        <span className="font-mono text-muted-foreground">{pctRestante}%</span>
                      </div>
                      <Progress value={pctRestante} className="h-2" />
                    </div>

                    {lote.observacoes ? (
                      <p className="text-xs text-muted-foreground">{lote.observacoes}</p>
                    ) : null}
                  </motion.article>
                );
              })
            )}
          </div>
        </TabsContent>

        <TabsContent value="movimentacoes" className="mt-0">
          <div className="rounded-xl border bg-card overflow-hidden">
            <Table>
              <TableHeader className="bg-surface-subtle/60">
                <TableRow>
                  <TableHead>Data</TableHead>
                  <TableHead>Lote</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Quantidade</TableHead>
                  <TableHead>Destino</TableHead>
                  <TableHead>Responsável</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleMovimentacoes.map((m) => {
                  const lote = visibleLotes.find((l) => l.id === m.loteId);
                  return (
                    <TableRow key={m.id}>
                      <TableCell className="font-mono text-xs">
                        {formatDateBr(m.dataMovimentacao)}
                      </TableCell>
                      <TableCell className="font-mono text-xs font-semibold">
                        {lote?.codigo ?? m.loteId}
                      </TableCell>
                      <TableCell>
                        <Badge variant={m.tipo === "doacao" ? "secondary" : "default"}>
                          {m.tipo === "doacao" ? "Doação" : "Plantio"}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono font-semibold tabular-nums">
                        -{m.quantidade} mudas
                      </TableCell>
                      <TableCell className="text-sm">{m.destinoDescricao}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {m.responsavelNome}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      </Tabs>

      {/* Dialog Novo Lote (RF22) */}
      <Dialog open={novoOpen} onOpenChange={setNovoOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">Cadastrar lote de mudas</DialogTitle>
            <DialogDescription>
              Permitido exclusivamente para unidades classificadas como viveiro.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateLote} className="flex flex-col gap-4">
            {erroLote ? (
              <Alert variant="destructive">
                <AlertDescription>{erroLote}</AlertDescription>
              </Alert>
            ) : null}

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="viv-sel">Viveiro de origem</Label>
              <Select value={viveiroId} onValueChange={setViveiroId}>
                <SelectTrigger id="viv-sel" aria-invalid={campoLote === "horta_id"}>
                  <SelectValue placeholder="Selecione o viveiro" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {viveiros.map((v) => (
                      <SelectItem key={v.id} value={v.id}>
                        {v.nome}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="viv-esp">Espécie</Label>
              <Select value={especieId} onValueChange={setEspecieId}>
                <SelectTrigger id="viv-esp" aria-invalid={campoLote === "especie_id"}>
                  <SelectValue placeholder="Selecione a espécie" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {especiesAtivas.map((e) => (
                      <SelectItem key={e.id} value={e.id}>
                        {e.nomePopular}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="viv-qtd">Quantidade de mudas</Label>
                <Input
                  id="viv-qtd"
                  aria-invalid={campoLote === "quantidade"}
                  type="number"
                  min={1}
                  required
                  value={qtdInicial}
                  onChange={(e) => setQtdInicial(e.target.value)}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="viv-data">Data de produção</Label>
                <Input
                  id="viv-data"
                  aria-invalid={campoLote === "data_producao"}
                  type="date"
                  required
                  value={dataProducao}
                  onChange={(e) => setDataProducao(e.target.value)}
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setNovoOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit">Cadastrar lote</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Baixa de Mudas (RF23, RF24, RNF11) */}
      <Dialog open={!!baixaLote} onOpenChange={(o) => !o && setBaixaLote(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">
              Baixa de mudas · {loteBaixa?.codigo}
            </DialogTitle>
            <DialogDescription>
              Saldo disponível atual:{" "}
              <strong className="font-mono text-foreground">{loteBaixa?.saldoAtual} mudas</strong>.
              Operações que excedam o saldo são recusadas automaticamente.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleBaixa} className="flex flex-col gap-4">
            {erroBaixa ? (
              <Alert variant="destructive">
                <AlertDescription>{erroBaixa}</AlertDescription>
              </Alert>
            ) : null}

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="bx-qtd">Quantidade</Label>
              <Input
                id="bx-qtd"
                aria-invalid={campoBaixa === "quantidade"}
                type="number"
                min={1}
                required
                value={qtdBaixa}
                onChange={(e) => setQtdBaixa(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="bx-data">Data</Label>
                <Input
                  id="bx-data"
                  aria-invalid={campoBaixa === "data"}
                  type="date"
                  required
                  value={dataMov}
                  onChange={(e) => setDataMov(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="bx-dest">Descrição do destino</Label>
                <Input
                  id="bx-dest"
                  aria-invalid={campoBaixa === "destinatario"}
                  required
                  minLength={2}
                  maxLength={100}
                  value={destinatario}
                  onChange={(e) => setDestinatario(e.target.value)}
                  placeholder="Ex.: Famílias do Bairro São João"
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setBaixaLote(null)}>
                Cancelar
              </Button>
              <Button type="submit">Confirmar baixa</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
