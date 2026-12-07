import { apiRequest } from "./client";
import type { components } from "./generated/schema";

export type LoteRespostaApi = components["schemas"]["LoteMudasResposta"];
export type LoteEntradaApi = components["schemas"]["LoteMudasEntrada"];
export type DoacaoEntradaApi = components["schemas"]["DoacaoEntrada"];
export type MovimentacaoRespostaApi = components["schemas"]["MovimentacaoResposta"];

/** GET /lotes-mudas: lotes do escopo do usuário. */
export function listarLotes(): Promise<LoteRespostaApi[]> {
  return apiRequest<LoteRespostaApi[]>("/lotes-mudas");
}

/** POST /lotes-mudas: só em unidades do tipo viveiro. */
export function criarLote(entrada: LoteEntradaApi): Promise<LoteRespostaApi> {
  return apiRequest<LoteRespostaApi>("/lotes-mudas", { method: "POST", body: entrada });
}

/** POST /lotes-mudas/{id}/doacoes. Estoque excedido vem como 422 com `detalhes.saldo`. */
export function registrarDoacao(
  loteId: number,
  entrada: DoacaoEntradaApi,
): Promise<MovimentacaoRespostaApi> {
  return apiRequest<MovimentacaoRespostaApi>(`/lotes-mudas/${loteId}/doacoes`, {
    method: "POST",
    body: entrada,
  });
}

/** GET /lotes-mudas/{id}/movimentacoes: da mais recente para a mais antiga, com `saldo_apos`. */
export function listarMovimentacoes(loteId: number): Promise<MovimentacaoRespostaApi[]> {
  return apiRequest<MovimentacaoRespostaApi[]>(`/lotes-mudas/${loteId}/movimentacoes`);
}
