import { describe, expect, it } from "vitest";
import type { PlantioRespostaApi } from "@/services/api/plantios";
import { eventoDaApi, historicoDaApi } from "@/services/api/mappers/agenda";
import {
  formularioParaEntradaPlantio,
  plantioDaApi,
  situacaoDaApi,
} from "@/services/api/mappers/plantio";

const respostaApi: PlantioRespostaApi = {
  id: 9,
  especie_id: 1,
  horta_id: 2,
  data_plantio: "2026-12-07",
  quantidade: 40,
  data_prevista_colheita: "2027-01-14",
  situacao: "colhido parcialmente",
  irrigacoes: [],
};

describe("mapeamento de plantio", () => {
  it("traduz a situação com espaços para o formato das telas", () => {
    expect(situacaoDaApi("em andamento")).toBe("em_andamento");
    expect(situacaoDaApi("colhido parcialmente")).toBe("colhido_parcialmente");
    expect(situacaoDaApi("colhido")).toBe("colhido");
  });

  it("converte o plantio, com ids em texto e sem canteiro", () => {
    const plantio = plantioDaApi(respostaApi);
    expect(plantio.id).toBe("9");
    expect(plantio.hortaId).toBe("2");
    expect(plantio.especieId).toBe("1");
    expect(plantio.dataColheitaPrevista).toBe("2027-01-14");
    expect(plantio.canteiro).toBe("");
    expect(plantio.situacao).toBe("colhido_parcialmente");
  });

  it("monta a entrada com ids numéricos e lote nulo quando não há lote", () => {
    expect(
      formularioParaEntradaPlantio({
        hortaId: "2",
        especieId: "1",
        dataPlantio: "2026-12-07",
        quantidade: 40,
      }),
    ).toEqual({
      horta_id: 2,
      especie_id: 1,
      data_plantio: "2026-12-07",
      quantidade: 40,
      lote_mudas_id: null,
    });
  });

  it("envia o lote de mudas como número quando escolhido", () => {
    const entrada = formularioParaEntradaPlantio({
      hortaId: "2",
      especieId: "1",
      dataPlantio: "2026-12-07",
      quantidade: 10,
      loteOrigemId: "5",
    });
    expect(entrada.lote_mudas_id).toBe(5);
  });
});

describe("mapeamento da agenda", () => {
  it("guarda o turno e o status de uma irrigação do cronograma", () => {
    const evento = eventoDaApi(
      {
        tipo: "irrigacao",
        data: "2026-12-07",
        plantio_id: 9,
        especie_id: 1,
        especie_nome: "Alface",
        quantidade: 40,
        irrigacao_id: 3,
        turno: "tarde",
        status: "atrasada",
        data_realizada: null,
        usuario_nome: null,
      },
      2,
    );
    expect(evento.hortaId).toBe("2");
    expect(evento.irrigacaoId).toBe("3");
    expect(evento.turno).toBe("tarde");
    expect(evento.status).toBe("atrasada");
    expect(evento.dataRealizada).toBeUndefined();
  });

  it("trata irrigação sem turno e sem usuário como nulos", () => {
    const evento = eventoDaApi(
      {
        tipo: "colheita_prevista",
        data: "2027-01-14",
        plantio_id: 9,
        especie_id: 1,
        especie_nome: "Alface",
        quantidade: 40,
        irrigacao_id: null,
        turno: null,
        status: null,
        data_realizada: null,
        usuario_nome: null,
      },
      2,
    );
    expect(evento.irrigacaoId).toBeUndefined();
    expect(evento.turno).toBeUndefined();
  });

  it("converte o histórico em irrigação realizada, com usuário nulo tratado", () => {
    const item = historicoDaApi(
      {
        irrigacao_id: 3,
        plantio_id: 9,
        especie_id: 1,
        especie_nome: "Alface",
        data_prevista: "2026-12-07",
        turno: "manha",
        data_realizada: "2026-12-07",
        usuario_id: null,
        usuario_nome: null,
      },
      2,
    );
    expect(item.status).toBe("realizada");
    expect(item.plantioId).toBe("9");
    expect(item.realizadaPorNome).toBeUndefined();
  });
});
