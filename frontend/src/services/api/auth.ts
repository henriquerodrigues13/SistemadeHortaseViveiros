import { apiRequest } from "./client";
import type { components } from "./generated/schema";

export type LoginEntradaApi = components["schemas"]["LoginEntrada"];
export type TokenRespostaApi = components["schemas"]["TokenResposta"];
export type UsuarioRespostaApi = components["schemas"]["UsuarioResposta"];
export type CadastroAdministradorApi = components["schemas"]["CadastroAdministrador"];

/** POST /auth/login: devolve o token de acesso. */
export function login(entrada: LoginEntradaApi): Promise<TokenRespostaApi> {
  return apiRequest<TokenRespostaApi>("/auth/login", {
    method: "POST",
    body: entrada,
    autenticado: false,
  });
}

/** GET /auth/eu: dados do usuário dono do token. */
export function quemSouEu(): Promise<UsuarioRespostaApi> {
  return apiRequest<UsuarioRespostaApi>("/auth/eu");
}

/** POST /auth/cadastro: cria um administrador (não devolve token). */
export function cadastrarAdministrador(
  entrada: CadastroAdministradorApi,
): Promise<UsuarioRespostaApi> {
  return apiRequest<UsuarioRespostaApi>("/auth/cadastro", {
    method: "POST",
    body: entrada,
    autenticado: false,
  });
}
