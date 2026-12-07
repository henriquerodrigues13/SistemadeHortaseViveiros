/**
 * Mapeadores alimentados com respostas reais da API (capturadas em GET, com e-mails trocados).
 * Os arquivos ficam em fixtures/. Se a API mudar o formato, este teste falha antes da tela.
 */
import { describe, expect, it } from "vitest";
import especiesJson from "./fixtures/especies.json";
import plantioJson from "./fixtures/plantio.json";
import colheitasJson from "./fixtures/colheitas.json";
import auditoriaJson from "./fixtures/auditoria.json";
import usuarioJson from "./fixtures/usuario-eu.json";
import type { RegistroAuditoriaRespostaApi } from "@/services/api/auditoria";
import type { ColheitaRespostaApi } from "@/services/api/colheitas";
import type { EspecieRespostaApi } from "@/services/api/especies";
import type { PlantioRespostaApi } from "@/services/api/plantios";
import type { UsuarioRespostaApi } from "@/services/api/auth";
import { auditoriaDaApi } from "@/services/api/mappers/auditoria";
import { colheitaDaApi, destinoDaApi } from "@/services/api/mappers/colheita";
import { especieDaApi } from "@/services/api/mappers/especie";
import { plantioDaApi, situacaoDaApi } from "@/services/api/mappers/plantio";
import { usuarioDaApi } from "@/services/api/mappers/usuario";

const especies = especiesJson as unknown as EspecieRespostaApi[];
const plantio = plantioJson as unknown as PlantioRespostaApi;
const colheitas = colheitasJson as unknown as ColheitaRespostaApi[];
const auditoria = auditoriaJson as unknown as RegistroAuditoriaRespostaApi[];
const usuario = usuarioJson as unknown as UsuarioRespostaApi;

describe("respostas reais: espécies", () => {
  it("converte todas as espécies, inclusive as com campos nulos", () => {
    expect(especies.length).toBeGreaterThan(0);
    for (const e of especies) {
      const m = especieDaApi(e);
      expect(m.id).toBe(String(e.id));
      expect(m.codigo).toBe(`#${e.id}`);
      expect(m.nomeCientifico).toBe(e.nome_cientifico ?? "");
      expect(m.ativa).toBe(e.ativo);
      expect(["hortalica", "erva_medicinal", "frutifera", "arvore_nativa", "tempero", "outro"]).toContain(m.tipo);
    }
  });
});

describe("respostas reais: plantio", () => {
  it("converte a situação com espaço para o formato das telas e preserva a data prevista", () => {
    const m = plantioDaApi(plantio);
    expect(situacaoDaApi("colhido parcialmente")).toBe("colhido_parcialmente");
    expect(m.situacao).toBe("colhido");
    expect(m.codigo).toBe("#1");
    expect(m.hortaId).toBe(String(plantio.horta_id));
    expect(m.canteiro).toBe("");
    expect(m.dataColheitaPrevista).toBe(plantio.data_prevista_colheita);
  });
});

describe("respostas reais: colheitas", () => {
  it("converte cada colheita com unidade e destino válidos", () => {
    for (const c of colheitas) {
      const m = colheitaDaApi(c);
      expect(["kg", "g", "macos", "unidades", "caixas"]).toContain(m.unidade);
      expect(["consumo", "venda", "doacao", "troca", "outro"]).toContain(m.destino);
      expect(m.plantioId).toBe(String(c.plantio_id));
      expect(destinoDaApi(c.destino)).toBe(m.destino);
    }
  });

  it("mostra 'Outro usuário' quando a colheita não tem nome de quem registrou", () => {
    const semNome = { ...colheitas[0], usuario_id: null, usuario_nome: null };
    expect(colheitaDaApi(semNome).registradaPorNome).toBe("Outro usuário");
  });
});

describe("respostas reais: auditoria", () => {
  it("converte cada registro, trata a data como UTC e exibe com resumo", () => {
    for (const a of auditoria) {
      const m = auditoriaDaApi(a);
      expect(m.dataHoraUtc.endsWith("Z") || /[+-]\d{2}:\d{2}$/.test(m.dataHoraUtc)).toBe(true);
      expect(m.resumo.length).toBeGreaterThan(0);
      expect(m.usuarioNome).toBe(a.usuario_nome);
    }
  });
});

describe("respostas reais: usuário logado", () => {
  it("mapeia o perfil da API para o perfil das telas", () => {
    const m = usuarioDaApi(usuario);
    expect(m.id).toBe(String(usuario.id));
    expect(["hoot", "admin", "responsavel"]).toContain(m.perfil);
    expect(m.senhaHash).toBe("");
  });
});
