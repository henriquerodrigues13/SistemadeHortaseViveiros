import { ArrowLeft, ShieldAlert } from "lucide-react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { canAccessFeature } from "@/domain/acesso";
import { PERFIL_LABEL } from "@/domain/labels";
import type { FeatureKey } from "@/domain/types";
import { useSession } from "@/services/session";

interface ProtectedRouteProps {
  feature?: FeatureKey;
  children: React.ReactNode;
}

export function ProtectedRoute({ feature, children }: ProtectedRouteProps) {
  const { user: currentUser, loading } = useSession();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-muted-foreground text-sm">
        Carregando ambiente de campo...
      </div>
    );
  }

  // RF05: usuário não autenticado só acessa login e cadastro de administrador
  if (!currentUser) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  // RF06 / RNF12: nega acesso fora do perfil e informa o motivo
  if (feature) {
    const check = canAccessFeature(currentUser, feature);
    if (!check.allowed) {
      return (
        <div className="mx-auto max-w-xl py-10">
          <div className="rounded-xl border border-[var(--destructive-border)] bg-card p-6 sm:p-8 flex flex-col gap-5">
            <div className="flex items-start gap-4">
              <div className="size-11 rounded-lg bg-[var(--destructive-soft)] text-destructive flex items-center justify-center shrink-0">
                <ShieldAlert className="size-5" aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-1.5">
                <h1 className="font-display text-xl font-semibold text-foreground">
                  Acesso restrito para o seu perfil
                </h1>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {check.motivo}
                </p>
              </div>
            </div>

            <div className="rounded-lg bg-surface-subtle px-4 py-3 text-xs text-muted-foreground flex flex-wrap items-center justify-between gap-2">
              <span>
                Perfil atual: <strong className="text-foreground">{PERFIL_LABEL[currentUser.perfil]}</strong>
              </span>
              <span className="font-mono">Controle de acesso · LGPD</span>
            </div>

            <div>
              <Button asChild variant="outline">
                <Link to="/">
                  <ArrowLeft data-icon="inline-start" />
                  Voltar para o Painel Principal
                </Link>
              </Button>
            </div>
          </div>
        </div>
      );
    }
  }

  return <>{children}</>;
}
