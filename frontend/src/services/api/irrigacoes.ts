import { apiRequest } from "./client";
import type { components } from "./generated/schema";

export type CronogramaRespostaApi = components["schemas"]["CronogramaResposta"];
export type HistoricoIrrigacaoApi = components["schemas"]["HistoricoIrrigacao"];
export type IrrigacaoRespostaApi = components["schemas"]["IrrigacaoResposta"];

/** Período que cobre todos os plantios (o cronograma exige data inicial e final). */
export const PERIODO_COMPLETO = { inicio: "2000-01-01", fim: "2099-12-31" } as const;

/** GET /hortas/{id}/cronograma: plantio, irrigações e colheita prevista, com extremos incluídos. */
export function cronogramaDaHorta(
  hortaId: number,
  inicio: string,
  fim: string,
): Promise<CronogramaRespostaApi> {
  return apiRequest<CronogramaRespostaApi>(`/hortas/${hortaId}/cronograma`, {
    query: { data_inicio: inicio, data_fim: fim },
  });
}

/** GET /hortas/{id}/irrigacoes: histórico de irrigações realizadas. */
export function historicoDaHorta(
  hortaId: number,
  inicio: string,
  fim: string,
): Promise<HistoricoIrrigacaoApi[]> {
  return apiRequest<HistoricoIrrigacaoApi[]>(`/hortas/${hortaId}/irrigacoes`, {
    query: { data_inicio: inicio, data_fim: fim },
  });
}

/** POST /irrigacoes/{id}/realizar: registra a rega de hoje com o responsável logado. */
export function realizarIrrigacao(id: number): Promise<IrrigacaoRespostaApi> {
  return apiRequest<IrrigacaoRespostaApi>(`/irrigacoes/${id}/realizar`, { method: "POST" });
}

/** DELETE /irrigacoes/{id}/realizar: desfaz o registro (só quem registrou, o admin da horta ou o Root). */
export function desfazerIrrigacao(id: number): Promise<IrrigacaoRespostaApi> {
  return apiRequest<IrrigacaoRespostaApi>(`/irrigacoes/${id}/realizar`, { method: "DELETE" });
}
