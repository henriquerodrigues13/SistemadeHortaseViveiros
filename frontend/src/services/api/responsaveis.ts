import { apiRequest } from "./client";
import type { components } from "./generated/schema";

export type ResponsavelRespostaApi = components["schemas"]["ResponsavelResposta"];
export type ResponsavelEntradaApi = components["schemas"]["ResponsavelEntrada"];
export type ResponsavelAtualizacaoApi = components["schemas"]["ResponsavelAtualizacao"];

/** GET /responsaveis: Administrador vê os das suas hortas; Root vê todos. */
export function listarResponsaveis(): Promise<ResponsavelRespostaApi[]> {
  return apiRequest<ResponsavelRespostaApi[]>("/responsaveis");
}

/** POST /responsaveis: só Administrador. Erros de campo chegam com `campo` (ex.: "email"). */
export function criarResponsavel(entrada: ResponsavelEntradaApi): Promise<ResponsavelRespostaApi> {
  return apiRequest<ResponsavelRespostaApi>("/responsaveis", { method: "POST", body: entrada });
}

export function buscarResponsavel(id: number): Promise<ResponsavelRespostaApi> {
  return apiRequest<ResponsavelRespostaApi>(`/responsaveis/${id}`);
}

/**
 * PATCH /responsaveis/{id}: a API só aceita nome, telefone, horta e ativo.
 * E-mail e perfil enviados aqui são ignorados pela API.
 */
export function atualizarResponsavel(
  id: number,
  parcial: ResponsavelAtualizacaoApi,
): Promise<ResponsavelRespostaApi> {
  return apiRequest<ResponsavelRespostaApi>(`/responsaveis/${id}`, {
    method: "PATCH",
    body: parcial,
  });
}
