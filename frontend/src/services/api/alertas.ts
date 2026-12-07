import { apiRequest } from "./client";
import type { components } from "./generated/schema";

export type AlertaRespostaApi = components["schemas"]["Alerta"];
export type AlertasRespostaApi = components["schemas"]["AlertasResposta"];

/** GET /alertas: já ordenados por urgência, com texto pronto. */
export function listarAlertas(hortaId?: number): Promise<AlertasRespostaApi> {
  return apiRequest<AlertasRespostaApi>("/alertas", { query: { horta_id: hortaId } });
}
