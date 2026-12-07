import { describe, expect, it } from "vitest";
import { CONTEUDO_ESPECIE_PADRAO, IMAGEM_ESPECIE_PADRAO } from "@/content/especies-conteudo";
import type { EspecieRespostaApi } from "@/services/api/especies";
import {
  especieDaApi,
  formularioParaEntradaEspecie,
} from "@/services/api/mappers/especie";

function respostaApi(over: Partial<EspecieRespostaApi> = {}): EspecieRespostaApi {
  return {
    id: 7,
    nome_popular: "Jambu",
    nome_cientifico: "Acmella oleracea",
    tipo: "hortalica",
    ciclo_dias: 45,
    necessidade_agua: "alta",
    necessidade_luz: "sol_pleno",
    dicas_cultivo: null,
    ativo: true,
    frequencia_irrigacao: "diária",
    ...over,
  };
}

describe("mapeamento de espécie", () => {
  it("traduz os tipos da API para os tipos das telas", () => {
    expect(especieDaApi(respostaApi({ tipo: "medicinal" })).tipo).toBe("erva_medicinal");
    expect(especieDaApi(respostaApi({ tipo: "fruta" })).tipo).toBe("frutifera");
    expect(especieDaApi(respostaApi({ tipo: "arvore" })).tipo).toBe("arvore_nativa");
    expect(especieDaApi(respostaApi({ tipo: "outro" })).tipo).toBe("outro");
  });

  it("calcula o intervalo de rega pela necessidade de água (RF10)", () => {
    expect(especieDaApi(respostaApi({ necessidade_agua: "alta" })).intervaloIrrigacaoDias).toBe(1);
    expect(especieDaApi(respostaApi({ necessidade_agua: "media" })).intervaloIrrigacaoDias).toBe(2);
    expect(especieDaApi(respostaApi({ necessidade_agua: "baixa" })).intervaloIrrigacaoDias).toBe(4);
  });

  it("anexa conteúdo educativo e imagem pelo nome popular", () => {
    const jambu = especieDaApi(respostaApi({ nome_popular: "JAMBÚ" }));
    expect(jambu.imagemUrl).toBe("/images/especie-jambu.jpg");
    expect(jambu.conteudoEducativo.resumo).toMatch(/espilantol/);
  });

  it("espécie nova recebe o conteúdo e a imagem padrão", () => {
    const nova = especieDaApi(respostaApi({ nome_popular: "Cupuaçu" }));
    expect(nova.imagemUrl).toBe(IMAGEM_ESPECIE_PADRAO);
    expect(nova.conteudoEducativo).toEqual(CONTEUDO_ESPECIE_PADRAO);
  });

  it("trata nome científico nulo como texto vazio", () => {
    expect(especieDaApi(respostaApi({ nome_cientifico: null })).nomeCientifico).toBe("");
  });

  it("monta a entrada da API com nome científico vazio como nulo", () => {
    const entrada = formularioParaEntradaEspecie({
      nomePopular: " Alface ",
      nomeCientifico: "  ",
      tipo: "erva_medicinal",
      cicloDias: 30,
      necessidadeAgua: "media",
      necessidadeLuz: "meia_sombra",
    });
    expect(entrada).toEqual({
      nome_popular: "Alface",
      nome_cientifico: null,
      tipo: "medicinal",
      ciclo_dias: 30,
      necessidade_agua: "media",
      necessidade_luz: "meia_sombra",
    });
  });
});
