import type { Colheita, DestinoColheita, Plantio, UnidadeColheita } from "@/domain/types";
import type { ColheitaEntradaApi, ColheitaRespostaApi } from "@/services/api/colheitas";

/** Unidades das telas para as da API (plano, seção 3.3). */
const UNIDADE_PARA_API: Record<UnidadeColheita, ColheitaEntradaApi["unidade"]> = {
  kg: "kg",
  g: "g",
  macos: "maco",
  unidades: "unidade",
  caixas: "caixa",
};

const UNIDADE_DA_API: Record<string, UnidadeColheita> = {
  kg: "kg",
  g: "g",
  maco: "macos",
  unidade: "unidades",
  caixa: "caixas",
};

/** Destinos: os mesmos valores nas duas pontas (consumo, venda, doacao, troca, outro). */
const DESTINOS: DestinoColheita[] = ["consumo", "venda", "doacao", "troca", "outro"];

export function destinoDaApi(valor: string): DestinoColheita {
  return (DESTINOS as string[]).includes(valor) ? (valor as DestinoColheita) : "outro";
}

/** Converte a colheita da API. Hortas e espécies vêm do plantio, que a API não repete. */
export function colheitaDaApi(dados: ColheitaRespostaApi, plantio?: Plantio): Colheita {
  return {
    id: String(dados.id),
    plantioId: String(dados.plantio_id),
    hortaId: plantio?.hortaId ?? "",
    especieId: plantio?.especieId ?? "",
    quantidade: dados.quantidade,
    unidade: UNIDADE_DA_API[dados.unidade] ?? "kg",
    dataColheita: dados.data,
    destino: destinoDaApi(dados.destino),
    registradaPorId: "",
    // Null quando a colheita foi registrada por outra pessoa (LGPD, plano 3.4).
    registradaPorNome: dados.usuario_nome ?? "Outro usuário",
    criadoEm: "",
  };
}

export interface FormularioColheita {
  plantioId: string;
  quantidade: number;
  unidade: UnidadeColheita;
  dataColheita: string;
  destino: DestinoColheita;
  ultimaColheita: boolean;
}

/** Corpo do POST /colheitas. Quantidade com até 2 casas, como número JSON. */
export function formularioParaEntradaColheita(f: FormularioColheita): ColheitaEntradaApi {
  return {
    plantio_id: Number(f.plantioId),
    quantidade: Math.round(f.quantidade * 100) / 100,
    unidade: UNIDADE_PARA_API[f.unidade],
    data: f.dataColheita,
    destino: f.destino,
    encerra_plantio: f.ultimaColheita,
  };
}
