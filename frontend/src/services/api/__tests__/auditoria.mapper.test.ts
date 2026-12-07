import { describe, expect, it } from "vitest";
import type { RegistroAuditoriaRespostaApi } from "@/services/api/auditoria";
import { auditoriaDaApi, formatarDataHoraUtcMenos3 } from "@/services/api/mappers/auditoria";
import { perfilDaApi } from "@/services/api/mappers/usuario";
import { formularioParaEntradaResponsavel, responsavelDaApi } from "@/services/api/mappers/responsavel";

const base: RegistroAuditoriaRespostaApi = {
  id: 12,
  entidade: "plantio",
  id_registro: 4,
  operacao: "criar",
  data_hora: "2026-12-07T15:30:00",
  usuario_id: 2,
  usuario_nome: "Maria",
  horta_id: 1,
  detalhes: null,
};

describe("auditoria", () => {
  it("trata data sem indicador de fuso como UTC e mostra em UTC-3", () => {
    const r = auditoriaDaApi(base);
    expect(r.dataHoraUtc).toBe("2026-12-07T15:30:00Z");
    expect(formatarDataHoraUtcMenos3(r.dataHoraUtc)).toBe("07/12/2026 12:30");
  });

  it("não duplica o indicador de fuso quando a data já traz um", () => {
    expect(auditoriaDaApi({ ...base, data_hora: "2026-12-07T15:30:00Z" }).dataHoraUtc).toBe(
      "2026-12-07T15:30:00Z",
    );
  });

  it("vira o dia para trás quando a hora UTC é antes de 03:00", () => {
    expect(formatarDataHoraUtcMenos3("2026-12-07T01:15:00Z")).toBe("06/12/2026 22:15");
  });

  it("usa o detalhe da API como resumo e monta um resumo quando ele falta", () => {
    expect(auditoriaDaApi({ ...base, detalhes: " Plantio criado " }).resumo).toBe("Plantio criado");
    expect(auditoriaDaApi(base).resumo).toBe("Criação de plantio #4");
  });

  it("aceita entidade ou operação fora da lista sem quebrar a tela", () => {
    const r = auditoriaDaApi({ ...base, entidade: "colheita", operacao: "outra" });
    expect(r.entidade).toBe("outro");
    expect(r.operacao).toBe("outro");
  });
});

describe("responsáveis", () => {
  it("mapeia rep para responsável e aceita telefone nulo", () => {
    expect(perfilDaApi("rep")).toBe("responsavel");
    const r = responsavelDaApi({
      id: 5,
      nome: "João",
      email: "joao@exemplo.org",
      telefone: null,
      tipo_perfil: "rep",
      horta_id: 3,
      ativo: true,
    });
    expect(r.telefone).toBe("");
    expect(r.hortaId).toBe("3");
  });

  it("manda telefone vazio como null e horta como número", () => {
    expect(
      formularioParaEntradaResponsavel({
        nome: " João ",
        email: " joao@exemplo.org ",
        telefone: "  ",
        senha: "senha-123",
        hortaId: "3",
      }),
    ).toEqual({
      nome: "João",
      email: "joao@exemplo.org",
      senha: "senha-123",
      telefone: null,
      horta_id: 3,
    });
  });
});
