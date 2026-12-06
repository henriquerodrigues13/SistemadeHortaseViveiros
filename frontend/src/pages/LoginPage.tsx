import { useState } from "react";
import { ArrowRight, KeyRound, Lock, Mail, ShieldCheck, Sprout } from "lucide-react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DEMO_CREDENTIALS, PROJECT_TEAM } from "@/domain/seed";
import { DomainError } from "@/domain/types";
import { useSemeia } from "@/services/store";

export function LoginPage() {
  const { currentUser, loading, login, quickDemoLogin } = useSemeia();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (currentUser) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro(null);
    setSubmitting(true);
    try {
      const user = await login(email, senha);
      toast.success(`Bem-vindo(a), ${user.nome}!`);
      navigate("/");
    } catch (err) {
      setErro(err instanceof DomainError ? err.mensagem : "Não foi possível entrar.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoClick = async (demoEmail: string) => {
    setErro(null);
    setSubmitting(true);
    try {
      const user = await quickDemoLogin(demoEmail);
      toast.success(`Sessão iniciada como ${user.nome}`);
      navigate("/");
    } catch (err) {
      setErro(err instanceof DomainError ? err.mensagem : "Erro ao entrar na conta de demonstração.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background grid min-[900px]:grid-cols-12">
      {/* Coluna Visual Editorial (Cametá / UFPA) */}
      <div className="min-[900px]:col-span-6 relative bg-[var(--rail)] text-[var(--rail-foreground)] p-6 min-[900px]:p-8 lg:p-12 flex flex-col justify-between gap-6 lg:gap-8 overflow-hidden">
        <div className="relative z-10 flex items-center gap-3">
          <div className="size-10 rounded-lg bg-[var(--rail-surface)] border border-[var(--rail-border)] flex items-center justify-center">
            <Sprout className="size-5 text-[var(--rail-accent)]" aria-hidden="true" />
          </div>
          <div className="flex flex-col">
            <span className="font-display text-xl font-semibold text-white">Semeia</span>
            <span className="text-xs text-[var(--rail-muted)]">
              Projeto Integrado I · FASI / UFPA Cametá
            </span>
          </div>
        </div>

        <div className="relative z-10 flex flex-col gap-5 max-w-xl">
          <h1 className="semeia-hero-in font-display text-3xl sm:text-4xl lg:text-[42px] font-semibold leading-[1.1] tracking-tight text-white">
            Hortas e viveiros comunitários sem planilhas soltas.
          </h1>
          <p className="semeia-hero-in text-sm sm:text-base text-[var(--rail-muted)] leading-relaxed max-w-lg">
            Organize espécies amazônicas, calcule datas de colheita e irrigação automaticamente,
            controle lotes de mudas em viveiros e compartilhe educação ambiental com a comunidade.
          </p>

          <div className="semeia-hero-media-in group rounded-xl overflow-hidden border border-[var(--rail-border)] bg-[var(--rail-surface)] shadow-lg">
            <div className="overflow-hidden">
              <img
                src="/images/viveiro-mudas.jpg"
                alt="Viveiro comunitário com bandejas de mudas organizadas sob sombrite"
                className="w-full h-44 sm:h-52 lg:h-64 object-cover transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03] motion-reduce:group-hover:scale-100"
              />
            </div>
            <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--rail-muted)]">
              <span>Demonstração contextualizada · Cametá – PA</span>
              <span className="text-[var(--rail-accent)]">Hortas, viveiros e educação ambiental</span>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex flex-col gap-3 text-xs text-[var(--rail-muted)] border-t border-[var(--rail-border)] pt-4">
          <div className="flex flex-col gap-1">
            <span className="text-[var(--rail-foreground)] font-medium">
              Design: {PROJECT_TEAM[0].membros.join(", ").replace(/, ([^,]*)$/, " e $1")}
            </span>
            <span className="leading-relaxed">
              {PROJECT_TEAM.slice(1)
                .map((g) => `${g.area}: ${g.membros.join(", ")}`)
                .join(" · ")}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="size-4 text-[var(--rail-accent)]" aria-hidden="true" />
              Credenciais protegidas com criptografia PBKDF2-SHA256
            </span>
            <span>Ambiente restrito a usuários autenticados</span>
          </div>
        </div>
      </div>

      {/* Coluna de Acesso */}
      <div className="min-[900px]:col-span-6 flex items-center justify-center p-5 min-[900px]:p-7 lg:p-12 min-w-0">
        <div className="w-full max-w-md min-w-0 flex flex-col gap-6">
          <div className="flex flex-col gap-1.5">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-foreground">
              Entrar no sistema
            </h2>
            <p className="text-sm text-muted-foreground">
              Acesse com suas credenciais ou escolha um perfil de demonstração abaixo.
            </p>
          </div>

          {erro ? (
            <Alert variant="destructive">
              <AlertDescription>{erro}</AlertDescription>
            </Alert>
          ) : null}

          <form onSubmit={handleSubmit} className="flex flex-col gap-4 rounded-xl border bg-card p-5 sm:p-6">
            <div className="flex flex-col gap-2">
              <Label htmlFor="login-email">E-mail institucional ou comunitário</Label>
              <div className="relative">
                <Mail className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <Input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ex.: lucas.miranda@cameta.org.br"
                  className="pl-9 h-10"
                />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="login-senha">Senha</Label>
              <div className="relative">
                <Lock className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <Input
                  id="login-senha"
                  type="password"
                  required
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  placeholder="Sua senha cadastrada"
                  className="pl-9 h-10"
                />
              </div>
            </div>

            <Button type="submit" disabled={submitting || loading} className="h-10 w-full mt-1">
              <span>{loading ? "Preparando base..." : submitting ? "Verificando..." : "Entrar no painel"}</span>
              <ArrowRight data-icon="inline-end" />
            </Button>

            <div className="pt-2 border-t flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>Gestor de uma nova horta?</span>
              <Link to="/cadastro" className="font-semibold text-primary hover:underline">
                Cadastrar como Administrador
              </Link>
            </div>
          </form>

          {/* Acesso Rápido para Apresentação / Testes de Perfil */}
          <div className="flex flex-col gap-2.5 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-muted-foreground">
              <span className="font-semibold text-foreground flex items-center gap-1.5">
                <KeyRound className="size-3.5 text-primary" aria-hidden="true" />
                Acesso rápido para demonstração
              </span>
              <span>Dados de exemplo restauráveis</span>
            </div>

            <div className="grid gap-2 min-w-0">
              {DEMO_CREDENTIALS.map((cred) => (
                <button
                  key={cred.email}
                  type="button"
                  data-demo-login={cred.email}
                  disabled={submitting || loading}
                  onClick={() => handleDemoClick(cred.email)}
                  className="w-full min-w-0 text-left rounded-lg border bg-card hover:bg-surface-subtle/70 active:scale-[0.99] px-3.5 py-2.5 transition-colors flex items-center justify-between gap-3 group disabled:opacity-60"
                >
                  <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-foreground">{cred.rotulo}</span>
                      <Badge variant="outline" className="font-mono text-[10px] px-1.5 py-0 max-w-full truncate">
                        {cred.email}
                      </Badge>
                    </div>
                    <span className="text-xs text-muted-foreground leading-snug">{cred.resumo}</span>
                  </div>
                  <ArrowRight
                    className="size-4 text-muted-foreground group-hover:text-primary group-hover:translate-x-1 transition-all duration-200 motion-reduce:group-hover:translate-x-0 shrink-0"
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
