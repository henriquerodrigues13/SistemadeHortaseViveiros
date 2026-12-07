import type { PerfilUsuario, Usuario } from "@/domain/types";
import type { UsuarioRespostaApi } from "@/services/api/auth";

/** Perfis da API (backend) para os perfis que as telas usam. */
const PERFIL_DA_API: Record<string, PerfilUsuario> = {
  root: "hoot",
  adm: "admin",
  rep: "responsavel",
};

/**
 * Perfil desconhecido vira "responsavel": é o perfil com menos permissões,
 * então um valor novo na API nunca libera ações indevidas na tela.
 */
export function perfilDaApi(tipo: string): PerfilUsuario {
  return PERFIL_DA_API[tipo] ?? "responsavel";
}

/** Converte o usuário da API para o modelo que as telas usam. */
export function usuarioDaApi(dados: UsuarioRespostaApi): Usuario {
  return {
    id: String(dados.id),
    nome: dados.nome,
    email: dados.email,
    telefone: dados.telefone ?? "",
    perfil: perfilDaApi(dados.tipo_perfil),
    senhaHash: "",
    ativo: true,
    criadoEm: "",
  };
}
