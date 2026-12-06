import { useMemo, useState } from "react";
import { Plus, ShieldCheck, UserCheck } from "lucide-react";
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
import { PERFIL_LABEL } from "@/domain/labels";
import { DomainError } from "@/domain/types";
import { useSemeia } from "@/services/store";

export function UsuariosPage() {
  const { db, currentUser, visibleHortas, registerResponsavel } = useSemeia();

  const [modalOpen, setModalOpen] = useState(false);
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [telefone, setTelefone] = useState("");
  const [senha, setSenha] = useState("");
  const [hortaId, setHortaId] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [campoErro, setCampoErro] = useState<string | null>(null);

  const usuariosVisiveis = useMemo(() => {
    if (!db || !currentUser) return [];
    if (currentUser.perfil === "hoot") return db.usuarios;
    if (currentUser.perfil === "admin") {
      return db.usuarios.filter(
        (u) => u.id === currentUser.id || u.criadoPorAdminId === currentUser.id,
      );
    }
    return [];
  }, [db, currentUser]);

  const hortaMap = useMemo(
    () => new Map((db?.hortas ?? []).map((h) => [h.id, h])),
    [db?.hortas],
  );

  const abrirModal = () => {
    setNome("");
    setEmail("");
    setTelefone("");
    setSenha("");
    setHortaId(visibleHortas[0]?.id ?? "");
    setErro(null);
    setCampoErro(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro(null);
    setCampoErro(null);
    try {
      const novo = await registerResponsavel({
        nome,
        email,
        telefone,
        senha,
        hortaId: hortaId || visibleHortas[0]?.id || "",
      });
      toast.success(`Responsável ${novo.nome} cadastrado e vinculado com senha criptografada!`);
      setModalOpen(false);
    } catch (err) {
      if (err instanceof DomainError) {
        setErro(err.mensagem);
        setCampoErro(err.campo);
      } else {
        setErro("Não foi possível cadastrar o responsável.");
      }
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-foreground">
            Usuários e Responsáveis de Campo
          </h1>
          <p className="text-sm text-muted-foreground">
            Cadastro de responsáveis vinculados a hortas e viveiros com coleta mínima de dados pessoais (LGPD).
          </p>
        </div>

        <Button
          type="button"
          onClick={abrirModal}
          disabled={visibleHortas.length === 0}
          className="h-10 shrink-0"
        >
          <Plus data-icon="inline-start" />
          Cadastrar responsável
        </Button>
      </div>

      <Alert>
        <ShieldCheck className="size-4" />
        <AlertDescription className="text-xs">
          <p>
            <strong>Conformidade LGPD e Segurança:</strong> somente{" "}
            <strong>nome, contato e perfil</strong> são coletados. O acesso a esta listagem é
            restrito a Administradores e Administrador Hoot.
          </p>
        </AlertDescription>
      </Alert>

      <section className="rounded-xl border bg-card overflow-hidden">
        <Table>
          <TableHeader className="bg-surface-subtle/60">
            <TableRow>
              <TableHead>Nome</TableHead>
              <TableHead>Contato (E-mail / Telefone)</TableHead>
              <TableHead>Perfil</TableHead>
              <TableHead>Unidade vinculada</TableHead>
              <TableHead>Proteção da senha</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {usuariosVisiveis.map((u) => (
              <TableRow key={u.id}>
                <TableCell className="font-semibold text-foreground">
                  <div className="flex items-center gap-2">
                    <UserCheck className="size-4 text-primary shrink-0" aria-hidden="true" />
                    <span>{u.nome}</span>
                  </div>
                </TableCell>
                <TableCell className="text-xs">
                  <div className="font-mono text-foreground">{u.email}</div>
                  <div className="text-muted-foreground">{u.telefone || "—"}</div>
                </TableCell>
                <TableCell>
                  <Badge variant={u.perfil === "hoot" ? "default" : "secondary"}>
                    {PERFIL_LABEL[u.perfil]}
                  </Badge>
                </TableCell>
                <TableCell className="text-sm">
                  {u.hortaId ? hortaMap.get(u.hortaId)?.nome ?? u.hortaId : "Escopo administrativo"}
                </TableCell>
                <TableCell className="font-mono text-[11px] text-muted-foreground">
                  {u.senhaHash.split("$")[0]} · hash protegido
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">Cadastrar responsável</DialogTitle>
            <DialogDescription>
              Crie a conta do responsável com e-mail único e vincule-o a uma horta ou viveiro.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {erro ? (
              <Alert variant="destructive">
                <AlertDescription>{erro}</AlertDescription>
              </Alert>
            ) : null}

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="rsp-nome">Nome completo</Label>
              <Input
                id="rsp-nome"
                required
                aria-invalid={campoErro === "nome"}
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex.: João Pedro Nunes"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="rsp-email">E-mail de acesso (único)</Label>
              <Input
                id="rsp-email"
                type="email"
                required
                aria-invalid={campoErro === "email"}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="joao@cameta.org.br"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="rsp-tel">Telefone de contato</Label>
              <Input
                id="rsp-tel"
                required
                value={telefone}
                onChange={(e) => setTelefone(e.target.value)}
                placeholder="(91) 99123-4567"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="rsp-horta">Horta ou viveiro vinculado</Label>
              <Select value={hortaId} onValueChange={setHortaId}>
                <SelectTrigger id="rsp-horta">
                  <SelectValue placeholder="Selecione a unidade" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {visibleHortas.map((h) => (
                      <SelectItem key={h.id} value={h.id}>
                        {h.nome}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="rsp-senha">Senha inicial (mínimo 6 caracteres)</Label>
              <Input
                id="rsp-senha"
                type="password"
                required
                minLength={6}
                aria-invalid={campoErro === "senha"}
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit">Criar conta do responsável</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
