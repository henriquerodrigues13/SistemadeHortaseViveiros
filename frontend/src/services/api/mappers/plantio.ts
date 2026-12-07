import type { Plantio, SituacaoPlantio } from "@/domain/types";
import type { PlantioEntradaApi, PlantioRespostaApi } from "@/services/api/plantios";

const SITUACAO_DA_API: Record<string, SituacaoPlantio> = {
  "em andamento": "em_andamento",
  "colhido parcialmente": "colhido_parcialmente",
  colhido: "colhido",
};

/** Situação vem da API com espaços ("em andamento"); a tela usa underscore. */
export function situacaoDaApi(situacao: string): SituacaoPlantio {
  return SITUACAO_DA_API[situacao] ?? "em_andamento";
}

/** Converte o plantio da API para o modelo das telas. */
export function plantioDaApi(dados: PlantioRespostaApi): Plantio {
  return {
    id: String(dados.id),
    // A API não tem código amigável nem canteiro: o id faz o papel do código (plano, 3.5).
    codigo: `#${dados.id}`,
    hortaId: String(dados.horta_id),
    especieId: String(dados.especie_id),
    canteiro: "",
    dataPlantio: dados.data_plantio,
    dataColheitaPrevista: dados.data_prevista_colheita,
    quantidade: dados.quantidade,
    situacao: situacaoDaApi(dados.situacao),
    criadoPorId: "",
    criadoEm: "",
    atualizadoEm: "",
  };
}

export interface FormularioPlantio {
  hortaId: string;
  especieId: string;
  dataPlantio: string;
  quantidade: number;
  loteOrigemId?: string;
}

/** Corpo do POST /plantios. Os ids são números na API. */
export function formularioParaEntradaPlantio(f: FormularioPlantio): PlantioEntradaApi {
  return {
    horta_id: Number(f.hortaId),
    especie_id: Number(f.especieId),
    data_plantio: f.dataPlantio,
    quantidade: f.quantidade,
    lote_mudas_id: f.loteOrigemId ? Number(f.loteOrigemId) : null,
  };
}
