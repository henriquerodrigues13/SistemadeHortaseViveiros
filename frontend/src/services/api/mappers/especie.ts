import { conteudoDaEspecie } from "@/content/especies-conteudo";
import { getWaterIntervalDays, normalizeText } from "@/domain/rules";
import type { Especie, NecessidadeAgua, NecessidadeLuz, TipoEspecie } from "@/domain/types";
import type {
  EspecieAtualizacaoApi,
  EspecieEntradaApi,
  EspecieRespostaApi,
} from "@/services/api/especies";

type TipoEspecieApi = EspecieEntradaApi["tipo"];

/** Tipos da API para os tipos das telas (plano, seção 3.3). */
const TIPO_DA_API: Record<TipoEspecieApi, TipoEspecie> = {
  hortalica: "hortalica",
  medicinal: "erva_medicinal",
  fruta: "frutifera",
  arvore: "arvore_nativa",
  tempero: "tempero",
  outro: "outro",
};

const TIPO_PARA_API: Record<TipoEspecie, TipoEspecieApi> = {
  hortalica: "hortalica",
  erva_medicinal: "medicinal",
  frutifera: "fruta",
  arvore_nativa: "arvore",
  tempero: "tempero",
  outro: "outro",
};

/** Campos do formulário de espécie, na forma que a tela usa. */
export interface FormularioEspecie {
  nomePopular: string;
  nomeCientifico: string;
  tipo: TipoEspecie;
  cicloDias: number;
  necessidadeAgua: NecessidadeAgua;
  necessidadeLuz: NecessidadeLuz;
}

/** Converte a espécie da API para o modelo das telas, com o conteúdo educativo local. */
export function especieDaApi(dados: EspecieRespostaApi): Especie {
  const { imagemUrl, conteudoEducativo } = conteudoDaEspecie(dados.nome_popular);
  const necessidadeAgua = dados.necessidade_agua as NecessidadeAgua;
  return {
    id: String(dados.id),
    // A API não tem código amigável: mostramos o id no lugar (plano, seção 3.5).
    codigo: `#${dados.id}`,
    nomePopular: dados.nome_popular,
    nomeNormalizado: normalizeText(dados.nome_popular),
    nomeCientifico: dados.nome_cientifico ?? "",
    tipo: TIPO_DA_API[dados.tipo as TipoEspecieApi] ?? "outro",
    cicloDias: dados.ciclo_dias,
    necessidadeAgua,
    // A API só usa a necessidade de água; o intervalo sai da regra padrão (RF10).
    intervaloIrrigacaoDias: getWaterIntervalDays(necessidadeAgua),
    necessidadeLuz: dados.necessidade_luz as NecessidadeLuz,
    imagemUrl,
    ativa: dados.ativo,
    conteudoEducativo,
    criadoEm: "",
  };
}

/** Corpo do POST /especies a partir do formulário. */
export function formularioParaEntradaEspecie(f: FormularioEspecie): EspecieEntradaApi {
  return {
    nome_popular: f.nomePopular.trim(),
    nome_cientifico: f.nomeCientifico.trim() || null,
    tipo: TIPO_PARA_API[f.tipo],
    ciclo_dias: f.cicloDias,
    necessidade_agua: f.necessidadeAgua,
    necessidade_luz: f.necessidadeLuz,
  };
}

/** Corpo do PUT /especies/{id} a partir do formulário (todos os campos editáveis). */
export function formularioParaAtualizacaoEspecie(f: FormularioEspecie): EspecieAtualizacaoApi {
  return formularioParaEntradaEspecie(f);
}
