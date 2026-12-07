import { apiRequest } from "./client";
import type { components } from "./generated/schema";

export type ColheitaRespostaApi = components["schemas"]["ColheitaResposta"];
export type ColheitaEntradaApi = components["schemas"]["ColheitaEntrada"];
export type ResumoProducaoApi = components["schemas"]["ResumoProducao"];

/** GET /colheitas?plantio_id=: a API exige o plantio (não há listagem geral). */
export function listarColheitas(plantioId: number): Promise<ColheitaRespostaApi[]> {
  return apiRequest<ColheitaRespostaApi[]>("/colheitas", { query: { plantio_id: plantioId } });
}

/** POST /colheitas. `encerra_plantio` marca a última colheita do plantio. */
export function criarColheita(entrada: ColheitaEntradaApi): Promise<ColheitaRespostaApi> {
  return apiRequest<ColheitaRespostaApi>("/colheitas", { method: "POST", body: entrada });
}

/** GET /colheitas/resumo: totais por espécie e unidade. Unidades diferentes não se somam. */
export function resumoColheitas(): Promise<ResumoProducaoApi[]> {
  return apiRequest<ResumoProducaoApi[]>("/colheitas/resumo");
}
