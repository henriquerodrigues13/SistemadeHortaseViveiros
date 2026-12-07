import type { PerfilUsuario } from "@/domain/types";
import type { ResponsavelEntradaApi, ResponsavelRespostaApi } from "@/services/api/responsaveis";
import { perfilDaApi } from "@/services/api/mappers/usuario";

/** Responsável no formato que a tela usa. A API não devolve senha nem criador. */
export interface ResponsavelTela {
  id: string;
  nome: string;
  email: string;
  telefone: string;
  perfil: PerfilUsuario;
  hortaId?: string;
  ativo: boolean;
}

/** Campos do formulário de cadastro de responsável. */
export interface FormularioResponsavel {
  nome: string;
  email: string;
  telefone: string;
  senha: string;
  hortaId: string;
}

export function responsavelDaApi(dados: ResponsavelRespostaApi): ResponsavelTela {
  return {
    id: String(dados.id),
    nome: dados.nome,
    email: dados.email,
    telefone: dados.telefone ?? "",
    perfil: perfilDaApi(dados.tipo_perfil),
    hortaId: dados.horta_id != null ? String(dados.horta_id) : undefined,
    ativo: dados.ativo,
  };
}

/** Corpo do POST /responsaveis. Telefone vazio vai como null. */
export function formularioParaEntradaResponsavel(f: FormularioResponsavel): ResponsavelEntradaApi {
  const telefone = f.telefone.trim();
  return {
    nome: f.nome.trim(),
    email: f.email.trim(),
    senha: f.senha,
    telefone: telefone || null,
    horta_id: Number(f.hortaId),
  };
}
