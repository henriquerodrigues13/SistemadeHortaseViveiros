import { apiRequest } from "./client";
import type { components } from "./generated/schema";

export type HortaRespostaApi = components["schemas"]["HortaResposta"];
export type HortaEntradaApi = components["schemas"]["HortaEntrada"];
export type HortaAtualizacaoApi = components["schemas"]["HortaAtualizacao"];

/** GET /hortas: lista só as hortas ativas. */
export function listarHortas(): Promise<HortaRespostaApi[]> {
  return apiRequest<HortaRespostaApi[]>("/hortas");
}

/** POST /hortas: somente administrador. */
export function criarHorta(entrada: HortaEntradaApi): Promise<HortaRespostaApi> {
  return apiRequest<HortaRespostaApi>("/hortas", { method: "POST", body: entrada });
}

/** PUT /hortas/{id}: atualização parcial, envie só os campos alterados. */
export function atualizarHorta(id: string, parcial: HortaAtualizacaoApi): Promise<HortaRespostaApi> {
  return apiRequest<HortaRespostaApi>(`/hortas/${id}`, { method: "PUT", body: parcial });
}

/** PATCH /hortas/{id}/inativar: a API não tem reativação de horta. */
export function inativarHorta(id: string): Promise<HortaRespostaApi> {
  return apiRequest<HortaRespostaApi>(`/hortas/${id}/inativar`, { method: "PATCH" });
}

/** DELETE /hortas/{id}: recusada (422) quando há plantios; a mensagem sugere inativar. */
export function excluirHorta(id: string): Promise<void> {
  return apiRequest<void>(`/hortas/${id}`, { method: "DELETE" });
}
