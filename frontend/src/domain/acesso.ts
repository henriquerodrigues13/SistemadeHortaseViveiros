/**
 * Controle de acesso por perfil, para esconder e bloquear telas no front.
 * A API é a autoridade: estas checagens só espelham o que o backend já recusa.
 */
import type { FeatureKey, Usuario } from "@/domain/types";

/** RF05, RF06, RNF12: Controle de acesso por perfil. */
export function canAccessFeature(user: Usuario | null, feature: FeatureKey): {
  allowed: boolean;
  motivo?: string;
} {
  if (!user) {
    return {
      allowed: false,
      motivo: "Você precisa estar autenticado para acessar esta área do sistema.",
    };
  }

  switch (feature) {
    case "usuarios_gerenciar":
      if (user.perfil === "responsavel") {
        return {
          allowed: false,
          motivo:
            "Acesso restrito a Administradores e Administrador Hoot (RF06 / RNF12 LGPD). Responsáveis de horta não acessam dados pessoais nem cadastro de outros usuários.",
        };
      }
      return { allowed: true };

    case "especies_gerenciar":
      if (user.perfil === "responsavel") {
        return {
          allowed: false,
          motivo:
            "Apenas Administradores e Administrador Hoot podem cadastrar, editar ou inativar espécies do catálogo global.",
        };
      }
      return { allowed: true };

    // Espelha o backend: só o administrador cria e altera hortas (POST /hortas).
    case "hortas_gerenciar":
      if (user.perfil !== "admin") {
        return {
          allowed: false,
          motivo:
            user.perfil === "hoot"
              ? "O Administrador Hoot consulta as hortas, mas o cadastro e a alteração de dados estruturais são feitos pelo Administrador da horta."
              : "Apenas Administradores podem cadastrar ou alterar dados estruturais de hortas e viveiros.",
        };
      }
      return { allowed: true };

    // Espelha o backend: só o administrador cria responsáveis (POST /responsaveis).
    case "responsaveis_criar":
      if (user.perfil !== "admin") {
        return {
          allowed: false,
          motivo: "Apenas Administradores cadastram responsáveis de horta.",
        };
      }
      return { allowed: true };

    case "auditoria":
      if (user.perfil === "responsavel") {
        return {
          allowed: false,
          motivo:
            "A auditoria é restrita a Administradores e ao Administrador Hoot (RNF12 LGPD).",
        };
      }
      return { allowed: true };

    case "suporte_hoot":
      if (user.perfil !== "hoot") {
        return {
          allowed: false,
          motivo: "Área técnica reservada ao perfil Administrador Hoot.",
        };
      }
      return { allowed: true };

    default:
      return { allowed: true };
  }
}
