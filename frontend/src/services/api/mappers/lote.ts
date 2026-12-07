import type { LoteMudas, MovimentacaoMuda } from "@/domain/types";
import type {
  DoacaoEntradaApi,
  LoteEntradaApi,
  LoteRespostaApi,
  MovimentacaoRespostaApi,
} from "@/services/api/lotes";

/** Campos do formulário de lote, na forma que a tela usa. */
export interface FormularioLote {
  viveiroId: string;
  especieId: string;
  quantidade: number;
  dataProducao: string;
}

/** Campos do formulário de doação. */
export interface FormularioDoacao {
  quantidade: number;
  destinatario: string;
  data: string;
}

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

/** Corpo do POST /lotes-mudas a partir do formulário. */
export function formularioParaEntradaLote(f: FormularioLote): LoteEntradaApi {
  return {
    horta_id: Number(f.viveiroId),
    especie_id: Number(f.especieId),
    quantidade: f.quantidade,
    data_producao: f.dataProducao,
  };
}

/** Corpo do POST /lotes-mudas/{id}/doacoes. */
export function formularioParaDoacao(f: FormularioDoacao): DoacaoEntradaApi {
  return {
    quantidade: f.quantidade,
    destinatario: f.destinatario.trim(),
    data: f.data,
  };
}

/**
 * Movimentação da API para o modelo das telas. A API não diz quem fez a ação
 * de outra pessoa (LGPD, plano 3.4): sem nome, mostramos "Outro usuário".
 */
export function movimentacaoDaApi(dados: MovimentacaoRespostaApi, lote: LoteMudas): MovimentacaoMuda {
  const plantioDestinoId = dados.plantio_id != null ? String(dados.plantio_id) : undefined;
  return {
    id: String(dados.id),
    loteId: String(dados.lote_mudas_id),
    viveiroId: lote.viveiroId,
    tipo: dados.tipo === "plantio" ? "plantio" : "doacao",
    quantidade: dados.quantidade,
    destinoDescricao:
      dados.tipo === "plantio"
        ? `Plantio #${dados.plantio_id ?? ""}`.trim()
        : (dados.destinatario ?? "Não informado"),
    plantioDestinoId,
    dataMovimentacao: dados.data,
    responsavelId: "",
    responsavelNome: dados.usuario_nome ?? "Outro usuário",
    criadoEm: "",
  };
}
