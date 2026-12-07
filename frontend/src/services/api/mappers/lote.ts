import type { LoteMudas } from "@/domain/types";
import type { LoteRespostaApi } from "@/services/api/lotes";

/** Converte o lote da API para o modelo das telas. */
export function loteDaApi(dados: LoteRespostaApi): LoteMudas {
  return {
    id: String(dados.id),
    codigo: `#${dados.id}`,
    viveiroId: String(dados.horta_id),
    especieId: String(dados.especie_id),
    quantidadeInicial: dados.quantidade_produzida,
    saldoAtual: dados.saldo,
    dataProducao: dados.data_producao,
    criadoPorId: "",
    criadoEm: "",
  };
}
