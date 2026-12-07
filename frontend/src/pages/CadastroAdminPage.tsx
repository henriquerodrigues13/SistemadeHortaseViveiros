import { useState } from "react";
import { motion } from "motion/react";
import { ArrowLeft, ShieldCheck, Sprout } from "lucide-react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { EXPO_OUT, usePrefersReducedMotion } from "@/components/motion/MotionPrimitives";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DomainError } from "@/domain/types";
import { useSemeia } from "@/services/store";
import { useSession } from "@/services/session";

export function CadastroAdminPage() {
  const { currentUser } = useSemeia();
  const { cadastrarAdministrador } = useSession();
  const navigate = useNavigate();
  const reducedMotion = usePrefersReducedMotion();

  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [telefone, setTelefone] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [campoErro, setCampoErro] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (currentUser) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro(null);
    setCampoErro(null);
    setSubmitting(true);
    try {
      const novo = await cadastrarAdministrador({ nome, email, telefone, senha });
      toast.success(`Conta de Administrador criada para ${novo.nome}!`);
      navigate("/");
    } catch (err) {
      if (err instanceof DomainError) {
        setErro(err.mensagem);
        setCampoErro(err.campo);
      } else {
        setErro("Erro ao realizar cadastro.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4 sm:p-8">
      <motion.div
        initial={reducedMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.34, ease: EXPO_OUT }}
        className="w-full max-w-lg rounded-xl border bg-card p-6 sm:p-8 flex flex-col gap-6"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="size-9 rounded-lg bg-primary text-primary-foreground flex items-center justify-center">
              <Sprout className="size-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-display text-xl font-semibold text-foreground">
                Cadastro de Administrador
              </h1>
              <p className="text-xs text-muted-foreground">
                Perfil gestor para cadastrar hortas, espécies e responsáveis
              </p>
            </div>
          </div>
          <Button asChild variant="ghost" size="sm">
            <Link to="/login">
              <ArrowLeft data-icon="inline-start" />
              Login
            </Link>
          </Button>
        </div>

        <Alert>
          <ShieldCheck className="size-4" />
          <AlertDescription className="text-xs">
            <p>
              <strong>Privacidade (LGPD):</strong> coletamos apenas nome, contato e perfil. Sua
              senha é protegida por hash PBKDF2-SHA256 antes de ser gravada.
            </p>
          </AlertDescription>
        </Alert>

        {erro ? (
          <Alert variant="destructive">
            <AlertDescription>{erro}</AlertDescription>
          </Alert>
        ) : null}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="adm-nome">Nome completo</Label>
            <Input
              id="adm-nome"
              required
              aria-invalid={campoErro === "nome"}
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex.: Maria Clara Ferreira"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="adm-email">E-mail (único no sistema)</Label>
            <Input
              id="adm-email"
              type="email"
              required
              aria-invalid={campoErro === "email"}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="clara@hortas.org.br"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="adm-tel">Telefone / WhatsApp de contato</Label>
            <Input
              id="adm-tel"
              required
              value={telefone}
              onChange={(e) => setTelefone(e.target.value)}
              placeholder="(91) 99100-0000"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="adm-senha">Senha (mínimo 6 caracteres)</Label>
            <Input
              id="adm-senha"
              type="password"
              required
              minLength={6}
              aria-invalid={campoErro === "senha"}
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              placeholder="Crie uma senha segura"
            />
          </div>

          <Button type="submit" disabled={submitting} className="h-10 mt-1">
            {submitting ? "Criando conta..." : "Criar conta de Administrador"}
          </Button>
        </form>
      </motion.div>
    </div>
  );
}
