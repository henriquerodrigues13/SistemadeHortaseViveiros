import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "../crypto";
import {
  advanceEmailRetryAttempt,
  assertPlantingCapacity,
  assertUniqueEmail,
  assertUniqueSpeciesName,
  buildUrgentAlerts,
  calculateExpectedHarvestDate,
  canAccessFeature,
  canDeleteGarden,
  canDeleteSpecies,
  generateIrrigationTasks,
  getIrrigationComputedStatus,
  isValidIsoDate,
  recalculatePlantingOnDateChange,
  searchSpecies,
  validateHarvestInput,
  validateNurseryBatchCreation,
  validateNurseryWithdrawal,
  validatePositiveNumber,
} from "../rules";
import type { Especie, Horta, Irrigacao, LogEmailResumo, LoteMudas, Plantio, Usuario } from "../types";

const especieExemplo: Especie = {
  id: "esp-1",
  codigo: "ESP-01",
  nomePopular: "Alface Crespa",
  nomeNormalizado: "alface crespa",
  nomeCientifico: "Lactuca sativa",
  tipo: "hortalica",
  cicloDias: 30,
  necessidadeAgua: "media",
  intervaloIrrigacaoDias: 2,
  necessidadeLuz: "meia_sombra",
  imagemUrl: "/images/especie-alface.jpg",
  ativa: true,
  criadoEm: "2026-01-01T00:00:00.000Z",
  conteudoEducativo: {
    resumo: "Folhosa",
    preparoSolo: "Composto",
    dicasRega: "Suave",
    consorcio: [],
    pragasComuns: "Lesmas",
    colheitaPontoIdeal: "30 dias",
    importanciaAmbiental: "Rotação",
  },
};

const hortaExemplo: Horta = {
  id: "hor-1",
  codigo: "HRT-01",
  nome: "Horta Brasília",
  tipoUnidade: "horta",
  localizacao: "Cametá",
  areaM2: 100,
  capacidadePlantas: 100,
  adminId: "usr-admin",
  notificacaoEmailAtiva: true,
  ativa: true,
  criadoEm: "2026-01-01T00:00:00.000Z",
};

describe("Regras de Negócio Semeia (RF01–RF25 e RNF01–RNF12)", () => {
  it("RNF01: criptografa senhas com salt e valida verificação", async () => {
    const hash1 = await hashPassword("SenhaForte123!");
    const hash2 = await hashPassword("SenhaForte123!");
    expect(hash1).not.toContain("SenhaForte123!");
    expect(hash1).not.toEqual(hash2);
    expect(await verifyPassword("SenhaForte123!", hash1)).toBe(true);
    expect(await verifyPassword("SenhaErrada", hash1)).toBe(false);
  });

  it("RF03 e RF07: bloqueia e-mail duplicado e espécie com nome popular duplicado (sem acento)", () => {
    const usuarios: Usuario[] = [
      {
        id: "u1",
        nome: "Admin",
        email: "admin@cameta.org.br",
        telefone: "91999",
        perfil: "admin",
        senhaHash: "x",
        ativo: true,
        criadoEm: "2026-01-01",
      },
    ];
    expect(() => assertUniqueEmail("ADMIN@cameta.org.br", usuarios)).toThrow(/já está em uso/i);

    const especies: Especie[] = [
      { ...especieExemplo, nomePopular: "Açaí", nomeNormalizado: "acai" },
    ];
    expect(() => assertUniqueSpeciesName("Acai", especies)).toThrow(/Já existe/i);
  });

  it("RF08: busca espécies ignorando acentos e caixa", () => {
    const especies: Especie[] = [
      { ...especieExemplo, nomePopular: "Açaí Nativo", nomeNormalizado: "acai nativo" },
      { ...especieExemplo, id: "esp-2", nomePopular: "Jambu", nomeNormalizado: "jambu" },
    ];
    expect(searchSpecies(especies, "acai")).toHaveLength(1);
    expect(searchSpecies(especies, "JAMB")).toHaveLength(1);
  });

  it("RNF04: impede exclusão de espécie ou horta com plantio vinculado", () => {
    const plantios: Plantio[] = [
      {
        id: "p1",
        codigo: "PLT-1",
        hortaId: "hor-1",
        especieId: "esp-1",
        canteiro: "A1",
        dataPlantio: "2026-10-01",
        dataColheitaPrevista: "2026-10-31",
        quantidade: 50,
        situacao: "em_andamento",
        criadoPorId: "u1",
        criadoEm: "2026-10-01",
        atualizadoEm: "2026-10-01",
      },
    ];
    expect(canDeleteSpecies("esp-1", plantios).permitido).toBe(false);
    expect(canDeleteGarden("hor-1", plantios).permitido).toBe(false);
    expect(canDeleteSpecies("esp-999", plantios).permitido).toBe(true);
  });

  it("RF09, RF10 e RF15: calcula colheita, gera irrigações e recalcula ao mudar data mantendo realizadas", () => {
    expect(calculateExpectedHarvestDate("2026-10-01", 30)).toBe("2026-10-31");

    const plantio: Plantio = {
      id: "p1",
      codigo: "PLT-1",
      hortaId: "hor-1",
      especieId: "esp-1",
      canteiro: "A1",
      dataPlantio: "2026-10-01",
      dataColheitaPrevista: "2026-10-31",
      quantidade: 30,
      situacao: "em_andamento",
      criadoPorId: "u1",
      criadoEm: "2026-10-01",
      atualizadoEm: "2026-10-01",
    };

    const tarefas = generateIrrigationTasks(plantio, especieExemplo);
    expect(tarefas.length).toBe(16); // dias 1,3,5...31

    const comUmaRealizada: Irrigacao[] = tarefas.map((t, idx) =>
      idx === 0 ? { ...t, status: "realizada", dataRealizada: "2026-10-01", realizadaPorId: "u1" } : t,
    );

    const recalculado = recalculatePlantingOnDateChange(
      plantio,
      "2026-10-05",
      especieExemplo,
      comUmaRealizada,
    );
    expect(recalculado.plantioAtualizado.dataColheitaPrevista).toBe("2026-11-04");
    expect(recalculado.irrigacoesAtualizadas.some((i) => i.status === "realizada")).toBe(true);
  });

  it("RF13 e RNF08: bloqueia capacidade excedida, datas inexistentes e quantidades <= 0", () => {
    const plantios: Plantio[] = [
      {
        id: "p1",
        codigo: "PLT-1",
        hortaId: "hor-1",
        especieId: "esp-1",
        canteiro: "A1",
        dataPlantio: "2026-10-01",
        dataColheitaPrevista: "2026-10-31",
        quantidade: 70,
        situacao: "em_andamento",
        criadoPorId: "u1",
        criadoEm: "2026-10-01",
        atualizadoEm: "2026-10-01",
      },
    ];
    expect(() => assertPlantingCapacity(hortaExemplo, plantios, 35)).toThrow(/Capacidade livre atual: 30/);
    expect(() => assertPlantingCapacity(hortaExemplo, plantios, 30)).not.toThrow();
    expect(isValidIsoDate("2026-02-31")).toBe(false);
    expect(() => validatePositiveNumber(0, "quantidade")).toThrow();
    expect(() => validatePositiveNumber(-5, "quantidade")).toThrow();
  });

  it("RF14, RF16 e RF17: identifica irrigação atrasada e ordena alertas atrasados primeiro", () => {
    const plantio: Plantio = {
      id: "p1",
      codigo: "PLT-1",
      hortaId: "hor-1",
      especieId: "esp-1",
      canteiro: "A1",
      dataPlantio: "2026-10-01",
      dataColheitaPrevista: "2026-10-11",
      quantidade: 20,
      situacao: "em_andamento",
      criadoPorId: "u1",
      criadoEm: "2026-10-01",
      atualizadoEm: "2026-10-01",
    };

    const irrs: Irrigacao[] = [
      { id: "i-fut", plantioId: "p1", hortaId: "hor-1", dataPrevista: "2026-10-11", status: "pendente" },
      { id: "i-atr", plantioId: "p1", hortaId: "hor-1", dataPrevista: "2026-10-08", status: "pendente" },
      { id: "i-hoj", plantioId: "p1", hortaId: "hor-1", dataPrevista: "2026-10-10", status: "pendente" },
    ];

    expect(getIrrigationComputedStatus(irrs[1], "2026-10-10")).toBe("atrasada");

    const alertas = buildUrgentAlerts({
      hortas: [hortaExemplo],
      plantios: [plantio],
      irrigacoes: irrs,
      especies: [especieExemplo],
      todayIso: "2026-10-10",
      antecedenciaDias: 1,
    });

    expect(alertas[0].urgencia).toBe("atrasado");
    expect(alertas[0].textoUrgencia).toContain("ATRASADO");
    expect(alertas[1].urgencia).toBe("hoje");
    expect(alertas[2].urgencia).toBe("proximo");
  });

  it("RF19 e RF20: recusa colheita antes do plantio ou quantidade <= 0", () => {
    const plantio: Plantio = {
      id: "p1",
      codigo: "PLT-1",
      hortaId: "hor-1",
      especieId: "esp-1",
      canteiro: "A1",
      dataPlantio: "2026-10-10",
      dataColheitaPrevista: "2026-11-10",
      quantidade: 20,
      situacao: "em_andamento",
      criadoPorId: "u1",
      criadoEm: "2026-10-10",
      atualizadoEm: "2026-10-10",
    };
    expect(() => validateHarvestInput(plantio, 5, "2026-10-09")).toThrow(/anterior à data do plantio/i);
    expect(() => validateHarvestInput(plantio, 0, "2026-10-12")).toThrow();
    expect(() => validateHarvestInput(plantio, 5, "2026-10-12")).not.toThrow();
  });

  it("RF22, RF24 e RNF11: restringe lotes a viveiro e impede saldo negativo de mudas", () => {
    expect(() => validateNurseryBatchCreation(hortaExemplo)).toThrow(/Viveiro/i);

    const lote: LoteMudas = {
      id: "l1",
      codigo: "LOT-01",
      viveiroId: "hor-2",
      especieId: "esp-1",
      quantidadeInicial: 100,
      saldoAtual: 25,
      dataProducao: "2026-10-01",
      criadoPorId: "u1",
      criadoEm: "2026-10-01",
    };
    expect(() => validateNurseryWithdrawal(lote, 30)).toThrow(/25 mudas/);
    expect(validateNurseryWithdrawal(lote, 10)).toBe(15);
  });

  it("RF06 e RNF12: restringe gestão de usuários/LGPD e catálogos para Responsável", () => {
    const resp: Usuario = {
      id: "r1",
      nome: "Carlos",
      email: "c@c.br",
      telefone: "91",
      perfil: "responsavel",
      senhaHash: "x",
      ativo: true,
      hortaId: "hor-1",
      criadoEm: "2026-01-01",
    };
    expect(canAccessFeature(resp, "usuarios_gerenciar").allowed).toBe(false);
    expect(canAccessFeature(resp, "especies_gerenciar").allowed).toBe(false);
    expect(canAccessFeature(resp, "plantios").allowed).toBe(true);
  });

  it("RNF09: retentativa de e-mail até 3 vezes a cada 15 minutos registrando falha definitiva", () => {
    let log: LogEmailResumo = {
      id: "e1",
      hortaId: "hor-1",
      hortaNome: "Horta Brasília",
      destinatarios: ["c@c.br"],
      dataReferencia: "2026-10-10",
      status: "aguardando_reenvio",
      tentativas: 1,
      maxTentativas: 3,
      intervaloMinutos: 15,
      conteudoResumo: "Resumo",
      historico: [{ tentativa: 1, dataHora: "2026-10-10T06:00:00Z", sucesso: false, detalhe: "Erro 1" }],
    };

    log = advanceEmailRetryAttempt(log, false, new Date("2026-10-10T06:15:00Z"));
    expect(log.tentativas).toBe(2);
    expect(log.status).toBe("aguardando_reenvio");

    log = advanceEmailRetryAttempt(log, false, new Date("2026-10-10T06:30:00Z"));
    expect(log.tentativas).toBe(3);
    expect(log.status).toBe("falha_definitiva");
    expect(log.historico).toHaveLength(3);
  });
});
