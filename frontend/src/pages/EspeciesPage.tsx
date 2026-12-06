import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { BookOpen, Droplets, Edit3, Leaf, Plus, Power, Search, Sun, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { EspecieDetailSheet } from "@/components/domain/EspecieDetailSheet";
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
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { AGUA_LABEL, LUZ_LABEL, TIPO_ESPECIE_LABEL } from "@/domain/labels";
import { searchSpecies } from "@/domain/rules";
import {
  DomainError,
  type Especie,
  type NecessidadeAgua,
  type NecessidadeLuz,
  type TipoEspecie,
} from "@/domain/types";
import { useSemeia } from "@/services/store";

export function EspeciesPage() {
  const {
    db,
    currentUser,
    createEspecie,
    updateEspecie,
    toggleEspecieAtiva,
    deleteEspecie,
  } = useSemeia();

  const [busca, setBusca] = useState("");
  const [tipoFiltro, setTipoFiltro] = useState<"todos" | TipoEspecie>("todos");
  const [statusFiltro, setStatusFiltro] = useState<"todas" | "ativas" | "inativas">("todas");
  const [fichaEspecie, setFichaEspecie] = useState<Especie | null>(null);
  const reducedMotion = usePrefersReducedMotion();

  // Modal Criar/Editar (RF01, RF07)
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Especie | null>(null);
  const [nomePopular, setNomePopular] = useState("");
  const [nomeCientifico, setNomeCientifico] = useState("");
  const [tipo, setTipo] = useState<TipoEspecie>("hortalica");
  const [cicloDias, setCicloDias] = useState("45");
  const [necessidadeAgua, setNecessidadeAgua] = useState<NecessidadeAgua>("media");
  const [necessidadeLuz, setNecessidadeLuz] = useState<NecessidadeLuz>("sol_pleno");
  const [resumoEdu, setResumoEdu] = useState("");
  const [dicasRega, setDicasRega] = useState("");
  const [preparoSolo, setPreparoSolo] = useState("");
  const [formErro, setFormErro] = useState<string | null>(null);

  // Proteção RNF04 ao tentar excluir
  const [deleteTarget, setDeleteTarget] = useState<Especie | null>(null);
  const [deleteBlockedMsg, setDeleteBlockedMsg] = useState<string | null>(null);

  const canManage = currentUser?.perfil !== "responsavel";

  // RF08 + RNF03: busca instantânea normalizada sem acentos
  const especiesFiltradas = useMemo(() => {
    const porBusca = searchSpecies(db?.especies ?? [], busca);
    return porBusca.filter((e) => {
      if (tipoFiltro !== "todos" && e.tipo !== tipoFiltro) return false;
      if (statusFiltro === "ativas" && !e.ativa) return false;
      if (statusFiltro === "inativas" && e.ativa) return false;
      return true;
    });
  }, [db?.especies, busca, tipoFiltro, statusFiltro]);

  const abrirCriar = () => {
    setEditing(null);
    setNomePopular("");
    setNomeCientifico("");
    setTipo("hortalica");
    setCicloDias("45");
    setNecessidadeAgua("media");
    setNecessidadeLuz("sol_pleno");
    setResumoEdu("");
    setDicasRega("");
    setPreparoSolo("");
    setFormErro(null);
    setFormOpen(true);
  };

  const abrirEditar = (esp: Especie) => {
    setEditing(esp);
    setNomePopular(esp.nomePopular);
    setNomeCientifico(esp.nomeCientifico);
    setTipo(esp.tipo);
    setCicloDias(String(esp.cicloDias));
    setNecessidadeAgua(esp.necessidadeAgua);
    setNecessidadeLuz(esp.necessidadeLuz);
    setResumoEdu(esp.conteudoEducativo.resumo);
    setDicasRega(esp.conteudoEducativo.dicasRega);
    setPreparoSolo(esp.conteudoEducativo.preparoSolo);
    setFormErro(null);
    setFormOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFormErro(null);
    try {
      const conteudo = {
        resumo: resumoEdu.trim() || "Espécie adaptada ao cultivo agroecológico comunitário.",
        preparoSolo: preparoSolo.trim() || "Canteiro fértil com composto orgânico curtido.",
        dicasRega: dicasRega.trim() || "Irrigar preferencialmente no início da manhã.",
        consorcio: editing?.conteudoEducativo.consorcio ?? ["Cebolinha", "Manjericão"],
        pragasComuns:
          editing?.conteudoEducativo.pragasComuns ?? "Monitorar folhas e usar controle biológico.",
        colheitaPontoIdeal:
          editing?.conteudoEducativo.colheitaPontoIdeal ??
          `Colheita estimada ao fim do ciclo de ${cicloDias} dias.`,
        importanciaAmbiental:
          editing?.conteudoEducativo.importanciaAmbiental ??
          "Contribui para a soberania alimentar e educação ambiental comunitária.",
      };

      if (editing) {
        updateEspecie(editing.id, {
          nomePopular,
          nomeCientifico,
          tipo,
          cicloDias: Number(cicloDias),
          necessidadeAgua,
          necessidadeLuz,
          conteudoEducativo: conteudo,
        });
        toast.success(`Espécie "${nomePopular}" atualizada.`);
      } else {
        createEspecie({
          nomePopular,
          nomeCientifico,
          tipo,
          cicloDias: Number(cicloDias),
          necessidadeAgua,
          necessidadeLuz,
          conteudoEducativo: conteudo,
        });
        toast.success(`Espécie "${nomePopular}" cadastrada no catálogo global!`);
      }
      setFormOpen(false);
    } catch (err) {
      setFormErro(err instanceof DomainError ? err.mensagem : "Erro ao salvar espécie.");
    }
  };

  const tentarExcluir = (esp: Especie) => {
    setDeleteTarget(esp);
    setDeleteBlockedMsg(null);
  };

  const confirmarExclusao = () => {
    if (!deleteTarget) return;
    try {
      deleteEspecie(deleteTarget.id);
      toast.success(`Espécie "${deleteTarget.nomePopular}" excluída.`);
      setDeleteTarget(null);
    } catch (err) {
      if (err instanceof DomainError) {
        // RNF04: impede exclusão e sugere inativação
        setDeleteBlockedMsg(err.mensagem);
      }
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-foreground">
            Catálogo Global de Espécies
          </h1>
          <p className="text-sm text-muted-foreground">
            Base única de espécies com busca insensível a acentos, parâmetros agronômicos e ficha educativa.
          </p>
        </div>

        {canManage ? (
          <Button type="button" onClick={abrirCriar} className="h-10 shrink-0">
            <Plus data-icon="inline-start" />
            Nova espécie
          </Button>
        ) : null}
      </div>

      {/* Busca e Filtros (RF08, RNF03) */}
      <div className="rounded-xl border bg-card p-4 grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-6 relative">
          <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <Input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar espécie (ex.: acai, jambu, alface)..."
            aria-label="Buscar espécie por nome popular ou científico"
            className="pl-9"
          />
        </div>

        <div className="md:col-span-3">
          <Select value={tipoFiltro} onValueChange={(v) => setTipoFiltro(v as typeof tipoFiltro)}>
            <SelectTrigger aria-label="Filtrar por tipo de espécie">
              <SelectValue placeholder="Todos os tipos" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="todos">Todos os tipos</SelectItem>
                <SelectItem value="hortalica">Hortaliça</SelectItem>
                <SelectItem value="erva_medicinal">Erva medicinal</SelectItem>
                <SelectItem value="arvore_nativa">Árvore nativa</SelectItem>
                <SelectItem value="tempero">Tempero</SelectItem>
                <SelectItem value="frutifera">Frutífera</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>

        <div className="md:col-span-3">
          <Select value={statusFiltro} onValueChange={(v) => setStatusFiltro(v as typeof statusFiltro)}>
            <SelectTrigger aria-label="Filtrar por status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="todas">Ativas e inativas ({especiesFiltradas.length})</SelectItem>
                <SelectItem value="ativas">Somente ativas</SelectItem>
                <SelectItem value="inativas">Somente inativas</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Grade de Espécies */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {especiesFiltradas.length === 0 ? (
          <div className="md:col-span-2 xl:col-span-3 rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">
            Nenhuma espécie encontrada para "{busca}".
          </div>
        ) : (
          especiesFiltradas.map((esp, idx) => (
            <motion.article
              key={esp.id}
              layout
              initial={reducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.28,
                delay: reducedMotion ? 0 : Math.min(idx * 0.035, 0.21),
                ease: EXPO_OUT,
              }}
              className="rounded-xl border bg-card overflow-hidden flex flex-col justify-between transition-colors duration-200 hover:border-primary/35"
            >
              <div>
                <div className="group/photo relative h-44 bg-surface-subtle overflow-hidden">
                  <img
                    src={esp.imagemUrl}
                    alt={esp.nomePopular}
                    className="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/photo:scale-[1.03] motion-reduce:group-hover/photo:scale-100"
                  />
                  <div className="absolute top-3 left-3 flex items-center gap-1.5">
                    <Badge className="font-mono text-[11px] bg-card/90 text-foreground hover:bg-card">
                      {esp.codigo}
                    </Badge>
                    {!esp.ativa ? (
                      <Badge variant="destructive" className="text-[11px]">
                        Inativa
                      </Badge>
                    ) : null}
                  </div>
                </div>

                <div className="p-4 flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="font-display text-lg font-semibold text-foreground">
                        {esp.nomePopular}
                      </h2>
                      <p className="text-xs italic text-muted-foreground">{esp.nomeCientifico}</p>
                    </div>
                    <Badge variant="secondary" className="text-xs shrink-0">
                      {TIPO_ESPECIE_LABEL[esp.tipo]}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-lg bg-surface-subtle/60 p-2.5 text-xs">
                    <div>
                      <span className="text-muted-foreground block">Ciclo</span>
                      <strong className="font-mono text-foreground">{esp.cicloDias}d</strong>
                    </div>
                    <div>
                      <span className="text-muted-foreground flex items-center gap-1">
                        <Droplets className="size-3 text-[var(--water)]" aria-hidden="true" />
                        Água
                      </span>
                      <strong className="text-foreground capitalize">{esp.necessidadeAgua}</strong>
                    </div>
                    <div>
                      <span className="text-muted-foreground flex items-center gap-1">
                        <Sun className="size-3 text-[var(--harvest)]" aria-hidden="true" />
                        Luz
                      </span>
                      <strong className="text-foreground truncate block">
                        {LUZ_LABEL[esp.necessidadeLuz]}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>

              <div className="px-4 pb-4 pt-2 border-t flex flex-wrap items-center justify-between gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setFichaEspecie(esp)}
                >
                  <BookOpen data-icon="inline-start" />
                  Ficha educativa
                </Button>

                {canManage ? (
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Editar ${esp.nomePopular}`}
                      onClick={() => abrirEditar(esp)}
                    >
                      <Edit3 />
                    </Button>
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      aria-label={esp.ativa ? `Inativar ${esp.nomePopular}` : `Reativar ${esp.nomePopular}`}
                      onClick={() => {
                        const res = toggleEspecieAtiva(esp.id);
                        toast.success(
                          `${res.nomePopular} ${res.ativa ? "reativada" : "inativada"}.`,
                        );
                      }}
                    >
                      <Power />
                    </Button>
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                      aria-label={`Excluir ${esp.nomePopular}`}
                      onClick={() => tentarExcluir(esp)}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                ) : null}
              </div>
            </motion.article>
          ))
        )}
      </div>

      {/* Ficha Botânica RF25 */}
      <EspecieDetailSheet
        especie={fichaEspecie}
        open={!!fichaEspecie}
        onOpenChange={(o) => !o && setFichaEspecie(null)}
      />

      {/* Dialog Cadastrar / Editar Espécie (RF01, RF07) */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">
              {editing ? `Editar ${editing.nomePopular}` : "Cadastrar nova espécie"}
            </DialogTitle>
            <DialogDescription>
              O nome popular não pode repetir no catálogo global do sistema.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="flex flex-col gap-4">
            {formErro ? (
              <Alert variant="destructive">
                <AlertDescription>{formErro}</AlertDescription>
              </Alert>
            ) : null}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="esp-nome">Nome popular</Label>
                <Input
                  id="esp-nome"
                  required
                  value={nomePopular}
                  onChange={(e) => setNomePopular(e.target.value)}
                  placeholder="Ex.: Chicória-do-Pará"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="esp-cie">Nome científico</Label>
                <Input
                  id="esp-cie"
                  required
                  value={nomeCientifico}
                  onChange={(e) => setNomeCientifico(e.target.value)}
                  placeholder="Ex.: Eryngium foetidum"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="esp-tipo">Tipo</Label>
                <Select value={tipo} onValueChange={(v) => setTipo(v as TipoEspecie)}>
                  <SelectTrigger id="esp-tipo">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="hortalica">Hortaliça</SelectItem>
                      <SelectItem value="erva_medicinal">Erva medicinal</SelectItem>
                      <SelectItem value="frutifera">Frutífera</SelectItem>
                      <SelectItem value="arvore_nativa">Árvore nativa</SelectItem>
                      <SelectItem value="tempero">Tempero</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="esp-ciclo">Ciclo em dias</Label>
                <Input
                  id="esp-ciclo"
                  type="number"
                  min={1}
                  required
                  value={cicloDias}
                  onChange={(e) => setCicloDias(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="esp-agua">Necessidade de água</Label>
                <Select
                  value={necessidadeAgua}
                  onValueChange={(v) => setNecessidadeAgua(v as NecessidadeAgua)}
                >
                  <SelectTrigger id="esp-agua">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="alta">{AGUA_LABEL.alta}</SelectItem>
                      <SelectItem value="media">{AGUA_LABEL.media}</SelectItem>
                      <SelectItem value="baixa">{AGUA_LABEL.baixa}</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="esp-luz">Necessidade de luz</Label>
                <Select
                  value={necessidadeLuz}
                  onValueChange={(v) => setNecessidadeLuz(v as NecessidadeLuz)}
                >
                  <SelectTrigger id="esp-luz">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="sol_pleno">Sol pleno</SelectItem>
                      <SelectItem value="meia_sombra">Meia-sombra</SelectItem>
                      <SelectItem value="sombra">Sombra</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="esp-resumo">Resumo educativo</Label>
              <Textarea
                id="esp-resumo"
                rows={2}
                value={resumoEdu}
                onChange={(e) => setResumoEdu(e.target.value)}
                placeholder="Breve descrição agronômica e ambiental..."
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="esp-solo">Preparo do solo</Label>
                <Textarea
                  id="esp-solo"
                  rows={2}
                  value={preparoSolo}
                  onChange={(e) => setPreparoSolo(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="esp-rega">Dicas de irrigação</Label>
                <Textarea
                  id="esp-rega"
                  rows={2}
                  value={dicasRega}
                  onChange={(e) => setDicasRega(e.target.value)}
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit">
                <Leaf data-icon="inline-start" />
                {editing ? "Salvar alterações" : "Cadastrar espécie"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Exclusão com proteção RNF04 */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir espécie {deleteTarget?.nomePopular}?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteBlockedMsg
                ? deleteBlockedMsg
                : "Caso não haja plantios vinculados, a espécie será removida permanentemente."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Fechar</AlertDialogCancel>
            {deleteBlockedMsg && deleteTarget ? (
              <Button
                type="button"
                onClick={() => {
                  toggleEspecieAtiva(deleteTarget.id);
                  toast.success(`Espécie "${deleteTarget.nomePopular}" inativada com segurança (RNF04).`);
                  setDeleteTarget(null);
                }}
              >
                Inativar espécie
              </Button>
            ) : (
              <AlertDialogAction
                onClick={confirmarExclusao}
                className="bg-destructive text-white hover:bg-destructive/90"
              >
                Excluir definitivamente
              </AlertDialogAction>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
