import { apiRequest } from "./client";
import type { components } from "./generated/schema";

export type LoteRespostaApi = components["schemas"]["LoteMudasResposta"];

/** GET /lotes-mudas. (A criação e as doações entram na Fase 5.) */
export function listarLotes(): Promise<LoteRespostaApi[]> {
  return apiRequest<LoteRespostaApi[]>("/lotes-mudas");
}
