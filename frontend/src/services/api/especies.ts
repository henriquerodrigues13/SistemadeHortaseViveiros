import { apiRequest } from "./client";
import type { components } from "./generated/schema";

export type EspecieRespostaApi = components["schemas"]["EspecieResposta"];
export type EspecieEntradaApi = components["schemas"]["EspecieEntrada"];
export type EspecieAtualizacaoApi = components["schemas"]["EspecieAtualizacao"];

export interface FiltrosEspeciesApi {
  busca?: string;
  incluirInativas?: boolean;
}

/** GET /especies: `busca` ignora acentos e maiúsculas; inativas só com `incluir_inativas`. */
export function listarEspecies(filtros: FiltrosEspeciesApi = {}): Promise<EspecieRespostaApi[]> {
  const busca = filtros.busca?.trim();
  return apiRequest<EspecieRespostaApi[]>("/especies", {
    query: {
      busca: busca ? busca : undefined,
      incluir_inativas: filtros.incluirInativas ? true : undefined,
    },
  });
}

export function criarEspecie(entrada: EspecieEntradaApi): Promise<EspecieRespostaApi> {
  return apiRequest<EspecieRespostaApi>("/especies", { method: "POST", body: entrada });
}

export function atualizarEspecie(
  id: string,
  dados: EspecieAtualizacaoApi,
): Promise<EspecieRespostaApi> {
  return apiRequest<EspecieRespostaApi>(`/especies/${id}`, { method: "PUT", body: dados });
}

export function inativarEspecie(id: string): Promise<EspecieRespostaApi> {
  return apiRequest<EspecieRespostaApi>(`/especies/${id}/inativar`, { method: "PATCH" });
}

export function excluirEspecie(id: string): Promise<void> {
  return apiRequest<void>(`/especies/${id}`, { method: "DELETE" });
}
