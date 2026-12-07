import { describe, expect, it } from "vitest";
import { addDaysIso, diffDaysIso, formatDateBr, isValidIsoDate, normalizeText } from "../format";
import { getIrrigationComputedStatus } from "../status";
import type { Irrigacao } from "../types";

describe("formatadores", () => {
  it("normaliza texto ignorando acentos, caixa e espaços extras", () => {
    expect(normalizeText("  Jambú  Ervas ")).toBe("jambu ervas");
  });

  it("valida datas reais no formato AAAA-MM-DD", () => {
    expect(isValidIsoDate("2026-02-28")).toBe(true);
    expect(isValidIsoDate("2026-02-31")).toBe(false);
    expect(isValidIsoDate("2026-13-01")).toBe(false);
  });

  it("soma dias sem deslocamento de fuso e calcula diferença em dias", () => {
    expect(addDaysIso("2026-12-31", 1)).toBe("2027-01-01");
    expect(diffDaysIso("2026-12-10", "2026-12-07")).toBe(3);
  });

  it("formata a data para o padrão brasileiro", () => {
    expect(formatDateBr("2026-12-07")).toBe("07/12/2026");
  });
});

describe("status de irrigação exibido", () => {
  const base: Irrigacao = {
    id: "1",
    plantioId: "1",
    hortaId: "1",
    dataPrevista: "2026-12-05",
    turno: "manha",
    status: "pendente",
    criadoEm: "",
  } as unknown as Irrigacao;

  it("marca como atrasada a rega pendente de data anterior a hoje", () => {
    expect(getIrrigationComputedStatus(base, "2026-12-07")).toBe("atrasada");
  });

  it("mantém realizada a rega já feita", () => {
    expect(getIrrigationComputedStatus({ ...base, status: "realizada" }, "2026-12-07")).toBe("realizada");
  });
});
