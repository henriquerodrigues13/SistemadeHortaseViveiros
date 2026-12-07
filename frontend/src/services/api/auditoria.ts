import { apiRequest } from "./client";
import type { components } from "./generated/schema";

export type RegistroAuditoriaRespostaApi = components["schemas"]["RegistroAuditoria"];

export interface FiltrosAuditoriaApi {
  entidade?: "plantio" | "irrigacao";
  operacao?: "criar" | "alterar" | "remover";
  limite?: number;
  deslocamento?: number;
}

/** GET /auditoria: só Administrador e Root. `limite` vai até 500. */
export function listarAuditoria(filtros: FiltrosAuditoriaApi = {}): Promise<RegistroAuditoriaRespostaApi[]> {
  return apiRequest<RegistroAuditoriaRespostaApi[]>("/auditoria", {
    query: {
      entidade: filtros.entidade,
      operacao: filtros.operacao,
      limite: filtros.limite,
      deslocamento: filtros.deslocamento,
    },
  });
}
