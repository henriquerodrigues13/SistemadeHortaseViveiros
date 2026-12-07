import { apiRequest } from "./client";
import type { components } from "./generated/schema";

export type PlantioRespostaApi = components["schemas"]["PlantioResposta"];
export type PlantioEntradaApi = components["schemas"]["PlantioEntrada"];
export type PlantioAtualizacaoApi = components["schemas"]["PlantioAtualizacao"];

/** GET /plantios/{id}. A API não tem listagem de plantios: a lista sai do cronograma. */
export function obterPlantio(id: number): Promise<PlantioRespostaApi> {
  return apiRequest<PlantioRespostaApi>(`/plantios/${id}`);
}

/** POST /plantios: a resposta já traz o cronograma de irrigações. */
export function criarPlantio(entrada: PlantioEntradaApi): Promise<PlantioRespostaApi> {
  return apiRequest<PlantioRespostaApi>("/plantios", { method: "POST", body: entrada });
}

/** PATCH /plantios/{id}: data e quantidade. */
export function atualizarPlantio(id: number, dados: PlantioAtualizacaoApi): Promise<PlantioRespostaApi> {
  return apiRequest<PlantioRespostaApi>(`/plantios/${id}`, { method: "PATCH", body: dados });
}

/** DELETE /plantios/{id}: recusado quando há colheita registrada. */
export function excluirPlantio(id: number): Promise<void> {
  return apiRequest<void>(`/plantios/${id}`, { method: "DELETE" });
}
