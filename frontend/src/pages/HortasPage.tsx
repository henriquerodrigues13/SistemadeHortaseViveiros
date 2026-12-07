import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { Edit3, Mail, MapPin, Plus, Power, Trash2, Users } from "lucide-react";
import { EXPO_OUT, usePrefersReducedMotion } from "@/components/motion/MotionPrimitives";
import { toast } from "sonner";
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
import { Switch } from "@/components/ui/switch";
import { TIPO_UNIDADE_LABEL } from "@/domain/labels";
import { DomainError, type Horta, type TipoUnidade } from "@/domain/types";
import { useResponsaveis } from "@/services/api/hooks";
import { useSession } from "@/services/session";
import {
  useExcluirHorta,
  useHortas,
  useInativarHorta,
  useSalvarHorta,
} from "@/services/api/hooks";
import { type FormularioHorta, percentualOcupacao } from "@/services/api/mappers/horta";

export function HortasPage() {
  const { user: currentUser } = useSession();
  const { data: responsaveis = [] } = useResponsaveis();
  const { data: hortas = [], isError, error } = useHortas();
  const inativarHortaMutation = useInativarHorta();
  const excluirHortaMutation = useExcluirHorta();

  const canManage = currentUser?.perfil !== "responsavel";
  const reducedMotion = usePrefersReducedMotion();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Horta | null>(null);
  const [nome, setNome] = useState("");
  const [tipoUnidade, setTipoUnidade] = useState<TipoUnidade>("horta");
  const [localizacao, setLocalizacao] = useState("");
  const [areaM2, setAreaM2] = useState("200");
  const [capacidadePlantas, setCapacidadePlantas] = useState("300");
  const [notificacaoEmailAtiva, setNotificacaoEmailAtiva] = useState(true);
  const [formErro, setFormErro] = useState<string | null>(null);
  const [campoErro, setCampoErro] = useState<string | null>(null);
  const salvarHortaMutation = useSalvarHorta(editing);

  const [deleteTarget, setDeleteTarget] = useState<Horta | null>(null);
  const [deleteBlockedMsg, setDeleteBlockedMsg] = useState<string | null>(null);

  const responsaveisPorHorta = useMemo(() => {
    const mapa = new Map<string, string[]>();
    for (const u of responsaveis) {
      if (u.hortaId && u.ativo) {
        const arr = mapa.get(u.hortaId) ?? [];
        arr.push(u.nome);
        mapa.set(u.hortaId, arr);
      }
    }
    return mapa;
  }, [responsaveis]);

  const abrirCriar = () => {
    setEditing(null);
    setNome("");
    setTipoUnidade("horta");
    setLocalizacao("");
    setAreaM2("200");
    setCapacidadePlantas("300");
    setNotificacaoEmailAtiva(true);
    setFormErro(null);
    setCampoErro(null);
    setFormOpen(true);
  };

  const abrirEditar = (h: Horta) => {
    setEditing(h);
    setNome(h.nome);
    setTipoUnidade(h.tipoUnidade);
    setLocalizacao(h.localizacao);
    setAreaM2(String(h.areaM2));
    setCapacidadePlantas(String(h.capacidadePlantas));
    setNotificacaoEmailAtiva(h.notificacaoEmailAtiva);
    setFormErro(null);
    setCampoErro(null);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErro(null);
    setCampoErro(null);
    const form: FormularioHorta = {
      nome,
      tipoUnidade,
      localizacao,
      areaM2: Number(areaM2),
      capacidadePlantas: Number(capacidadePlantas),
      notificacaoEmailAtiva,
    };
    try {
      await salvarHortaMutation.mutateAsync(form);
      toast.success(editing ? `Unidade "${nome}" atualizada.` : `Unidade "${nome}" cadastrada!`);
      setFormOpen(false);
    } catch (err) {
      setFormErro(err instanceof DomainError ? err.mensagem : "Erro ao salvar unidade.");
      setCampoErro(err instanceof DomainError ? err.campo : null);
    }
  };

  const inativar = async (horta: Horta, mensagem = `Unidade "${horta.nome}" inativada.`) => {
    try {
      await inativarHortaMutation.mutateAsync(horta.id);
      toast.success(mensagem);
    } catch (err) {
      toast.error(err instanceof DomainError ? err.mensagem : "Erro ao inativar unidade.");
    }
  };

  const confirmarExclusao = async () => {
    if (!deleteTarget) return;
    try {
      await excluirHortaMutation.mutateAsync(deleteTarget.id);
      toast.success(`Unidade "${deleteTarget.nome}" excluída.`);
      setDeleteTarget(null);
    } catch (err) {
      if (err instanceof DomainError) {
        setDeleteBlockedMsg(err.mensagem);
      }
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-foreground">
            Hortas e Viveiros Comunitários
          </h1>
          <p className="text-sm text-muted-foreground">
            Cadastro de áreas de cultivo, capacidade de plantas, classificação como viveiro e notificações diárias.
          </p>
        </div>

        {canManage ? (
          <Button type="button" onClick={abrirCriar} className="h-10 shrink-0">
            <Plus data-icon="inline-start" />
            Nova unidade
          </Button>
        ) : null}
      </div>

      {isError ? (
        <Alert variant="destructive">
          <AlertDescription>
            {error instanceof DomainError ? error.mensagem : "Não foi possível carregar as unidades."}
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {hortas.map((h, idx) => {
          // Ocupação vem da API (`ocupacao` e `capacidade_livre`), não dos plantios locais.
          const cap = {
            ocupadas: h.ocupacao ?? 0,
            livre: h.capacidadeLivre ?? 0,
            percentual: percentualOcupacao(h),
          };
          const resps = responsaveisPorHorta.get(h.id) ?? [];
          return (
            <motion.article
              key={h.id}
              initial={reducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.28,
                delay: reducedMotion ? 0 : Math.min(idx * 0.045, 0.18),
                ease: EXPO_OUT,
              }}
              className="rounded-xl border bg-card p-5 flex flex-col gap-4 transition-colors duration-200 hover:border-primary/35"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-col gap-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="font-display text-lg font-semibold text-foreground">{h.nome}</h2>
                    <Badge variant="outline" className="font-mono text-xs">
                      {h.codigo}
                    </Badge>
                    <Badge variant={h.tipoUnidade === "viveiro" ? "default" : "secondary"}>
                      {TIPO_UNIDADE_LABEL[h.tipoUnidade]}
                    </Badge>
                    {!h.ativa ? <Badge variant="destructive">Inativa</Badge> : null}
                  </div>
                  <span className="text-xs text-muted-foreground flex items-center gap-1.5">
                    <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                    {h.localizacao}
                  </span>
                </div>

                {canManage ? (
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Editar ${h.nome}`}
                      onClick={() => abrirEditar(h)}
                    >
                      <Edit3 />
                    </Button>
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Inativar ${h.nome}`}
                      onClick={() => inativar(h)}
                    >
                      <Power />
                    </Button>
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                      aria-label={`Excluir ${h.nome}`}
                      onClick={() => {
                        setDeleteTarget(h);
                        setDeleteBlockedMsg(null);
                      }}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                ) : null}
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="text-muted-foreground">
                    Ocupação: <strong className="font-mono text-foreground">{cap.ocupadas}</strong> /{" "}
                    {h.capacidadePlantas} plantas ({cap.livre} livres)
                  </span>
                  <span className="font-mono font-semibold text-foreground">{h.areaM2} m²</span>
                </div>
                <Progress value={cap.percentual} className="h-2" />
              </div>

              <div className="pt-2 border-t flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <Users className="size-3.5" aria-hidden="true" />
                  Responsável:{" "}
                  <strong className="text-foreground">
                    {resps.length > 0 ? resps.join(", ") : "Administrador gestor"}
                  </strong>
                </span>
                <span className="flex items-center gap-1.5">
                  <Mail className="size-3.5" aria-hidden="true" />
                  Resumo diário:{" "}
                  <strong className="text-foreground">
                    {h.notificacaoEmailAtiva ? "Ativo" : "Desativado"}
                  </strong>
                </span>
              </div>
            </motion.article>
          );
        })}
      </div>

      {/* Dialog Criar / Editar Horta ou Viveiro */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">
              {editing ? `Editar ${editing.nome}` : "Cadastrar horta ou viveiro"}
            </DialogTitle>
            <DialogDescription>
              Defina localização, área, capacidade de plantas e se a unidade opera como viveiro de mudas.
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
                <Label htmlFor="hor-nome">Nome da unidade</Label>
                <Input
                  id="hor-nome"
                  aria-invalid={campoErro === "nome"}
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Ex.: Horta Comunitária Marambaia"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="hor-tipo">Classificação</Label>
                <Select value={tipoUnidade} onValueChange={(v) => setTipoUnidade(v as TipoUnidade)}>
                  <SelectTrigger id="hor-tipo" aria-invalid={campoErro === "tipo"}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="horta">Horta Comunitária</SelectItem>
                      <SelectItem value="viveiro">Viveiro de Mudas</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="hor-loc">Localização</Label>
              <Input
                id="hor-loc"
                aria-invalid={campoErro === "localizacao"}
                required
                value={localizacao}
                onChange={(e) => setLocalizacao(e.target.value)}
                placeholder="Rua, bairro e referência em Cametá/PA"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="hor-area">Área (m²)</Label>
                <Input
                  id="hor-area"
                  aria-invalid={campoErro === "area"}
                  type="number"
                  min={1}
                  required
                  value={areaM2}
                  onChange={(e) => setAreaM2(e.target.value)}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="hor-cap">Capacidade (plantas)</Label>
                <Input
                  id="hor-cap"
                  aria-invalid={campoErro === "capacidade_plantas"}
                  type="number"
                  min={1}
                  required
                  value={capacidadePlantas}
                  onChange={(e) => setCapacidadePlantas(e.target.value)}
                />
              </div>
            </div>

            <label className="flex items-center justify-between rounded-lg border p-3 cursor-pointer">
              <div className="flex flex-col">
                <span className="text-sm font-medium text-foreground">
                  Notificação diária por e-mail
                </span>
                <span className="text-xs text-muted-foreground">
                  Envia resumo das tarefas do dia e atrasos aos responsáveis.
                </span>
              </div>
              <Switch checked={notificacaoEmailAtiva} onCheckedChange={setNotificacaoEmailAtiva} />
            </label>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit">
                {editing ? "Salvar alterações" : "Cadastrar unidade"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Proteção RNF04 */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir unidade {deleteTarget?.nome}?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteBlockedMsg
                ? deleteBlockedMsg
                : "Se não houver plantios vinculados, a unidade será removida."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Fechar</AlertDialogCancel>
            {deleteBlockedMsg && deleteTarget ? (
              <Button
                type="button"
                onClick={async () => {
                  await inativar(
                    deleteTarget,
                    `Unidade "${deleteTarget.nome}" inativada com segurança (RNF04).`,
                  );
                  setDeleteTarget(null);
                }}
              >
                Inativar unidade
              </Button>
            ) : (
              <AlertDialogAction
                onClick={confirmarExclusao}
                className="bg-destructive text-white hover:bg-destructive/90"
              >
                Confirmar exclusão
              </AlertDialogAction>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
