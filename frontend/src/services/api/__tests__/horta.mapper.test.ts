import { describe, expect, it } from "vitest";
import type { Horta } from "@/domain/types";
import type { HortaRespostaApi } from "@/services/api/hortas";
import {
  formularioParaAtualizacaoHorta,
  formularioParaEntradaHorta,
  hortaDaApi,
  percentualOcupacao,
} from "@/services/api/mappers/horta";

const respostaApi: HortaRespostaApi = {
  id: 3,
  nome: "Horta Marambaia",
  localizacao: "Rua 1, Marambaia",
  area: 120.5,
  capacidade_plantas: 300,
  tipo: "viveiro",
  ativo: true,
  notificacao_email: false,
  ocupacao: 75,
  capacidade_livre: 225,
};

const horta: Horta = hortaDaApi(respostaApi);

describe("mapeamento de horta", () => {
  it("converte o registro da API para o modelo das telas", () => {
    expect(horta.id).toBe("3");
    expect(horta.codigo).toBe("#3");
    expect(horta.tipoUnidade).toBe("viveiro");
    expect(horta.areaM2).toBe(120.5);
    expect(horta.capacidadePlantas).toBe(300);
    expect(horta.notificacaoEmailAtiva).toBe(false);
    expect(horta.ocupacao).toBe(75);
    expect(horta.capacidadeLivre).toBe(225);
  });

  it("calcula o percentual de uso a partir da ocupação da API", () => {
    expect(percentualOcupacao(horta)).toBe(25);
    expect(percentualOcupacao({ capacidadePlantas: 0, ocupacao: 0 })).toBe(0);
  });

  it("monta o corpo de criação com os nomes da API", () => {
    expect(
      formularioParaEntradaHorta({
        nome: " Nova ",
        tipoUnidade: "horta",
        localizacao: "Centro",
        areaM2: 80,
        capacidadePlantas: 100,
        notificacaoEmailAtiva: true,
      }),
    ).toEqual({
      nome: "Nova",
      localizacao: "Centro",
      area: 80,
      capacidade_plantas: 100,
      tipo: "horta",
      notificacao_email: true,
    });
  });

  it("envia na atualização só os campos que mudaram", () => {
    const alteracao = formularioParaAtualizacaoHorta(horta, {
      nome: horta.nome,
      tipoUnidade: horta.tipoUnidade,
      localizacao: horta.localizacao,
      areaM2: horta.areaM2,
      capacidadePlantas: 400,
      notificacaoEmailAtiva: horta.notificacaoEmailAtiva,
    });
    expect(alteracao).toEqual({ capacidade_plantas: 400 });
  });

  it("não envia nada quando o formulário não mudou", () => {
    const alteracao = formularioParaAtualizacaoHorta(horta, {
      nome: horta.nome,
      tipoUnidade: horta.tipoUnidade,
      localizacao: horta.localizacao,
      areaM2: horta.areaM2,
      capacidadePlantas: horta.capacidadePlantas,
      notificacaoEmailAtiva: horta.notificacaoEmailAtiva,
    });
    expect(alteracao).toEqual({});
  });
});
