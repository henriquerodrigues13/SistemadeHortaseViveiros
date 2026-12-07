import { describe, expect, it } from "vitest";
import type { Plantio } from "@/domain/types";
import type { AlertaRespostaApi } from "@/services/api/alertas";
import type { ColheitaRespostaApi } from "@/services/api/colheitas";
import { alertaDaApi } from "@/services/api/mappers/alerta";
import {
  colheitaDaApi,
  destinoDaApi,
  formularioParaEntradaColheita,
} from "@/services/api/mappers/colheita";

const plantio: Plantio = {
  id: "9",
  codigo: "#9",
  hortaId: "2",
  especieId: "1",
  canteiro: "",
  dataPlantio: "2026-11-01",
  dataColheitaPrevista: "2026-12-01",
  quantidade: 40,
  situacao: "em_andamento",
  criadoPorId: "",
  criadoEm: "",
  atualizadoEm: "",
};

const colheitaApi: ColheitaRespostaApi = {
  id: 4,
  plantio_id: 9,
  quantidade: 1.5,
  unidade: "maco",
  data: "2026-12-07",
  destino: "doacao",
  usuario_id: null,
  usuario_nome: null,
  situacao_plantio: "colhido parcialmente",
};

describe("mapeamento de colheita", () => {
  it("traduz a unidade da API (maco) para a da tela (macos)", () => {
    expect(colheitaDaApi(colheitaApi, plantio).unidade).toBe("macos");
  });

  it("herda horta e espécie do plantio e trata usuário nulo como outro usuário", () => {
    const colheita = colheitaDaApi(colheitaApi, plantio);
    expect(colheita.hortaId).toBe("2");
    expect(colheita.especieId).toBe("1");
    expect(colheita.registradaPorNome).toBe("Outro usuário");
  });

  it("destino fora da lista vira outro", () => {
    expect(destinoDaApi("doacao")).toBe("doacao");
    expect(destinoDaApi("algum_valor_novo")).toBe("outro");
  });

  it("envia a unidade traduzida, a quantidade com 2 casas e encerra_plantio", () => {
    expect(
      formularioParaEntradaColheita({
        plantioId: "9",
        quantidade: 1.234,
        unidade: "caixas",
        dataColheita: "2026-12-07",
        destino: "venda",
        ultimaColheita: true,
      }),
    ).toEqual({
      plantio_id: 9,
      quantidade: 1.23,
      unidade: "caixa",
      data: "2026-12-07",
      destino: "venda",
      encerra_plantio: true,
    });
  });
});

describe("mapeamento de alerta", () => {
  const alertaApi: AlertaRespostaApi = {
    tipo: "irrigacao",
    urgencia: "atrasado",
    texto: "Atrasado há 2 dias",
    dias: -2,
    data_prevista: "2026-12-05",
    turno: "manha",
    horta_id: 2,
    horta_nome: "Horta Marambaia",
    plantio_id: 9,
    especie_id: 1,
    especie_nome: "Alface",
    irrigacao_id: 3,
  };

  it("usa o texto de urgência da API e o id da irrigação para registrar a rega", () => {
    const alerta = alertaDaApi(alertaApi);
    expect(alerta.textoUrgencia).toBe("Atrasado há 2 dias");
    expect(alerta.irrigacaoId).toBe("3");
    expect(alerta.diasDiferenca).toBe(-2);
    expect(alerta.canteiro).toBe("");
  });

  it("colheita sem irrigação não tem irrigacaoId e urgência desconhecida vira próximo", () => {
    const alerta = alertaDaApi({
      ...alertaApi,
      tipo: "colheita",
      urgencia: "futuro",
      irrigacao_id: null,
    });
    expect(alerta.tipo).toBe("colheita");
    expect(alerta.irrigacaoId).toBeUndefined();
    expect(alerta.urgencia).toBe("proximo");
  });
});
