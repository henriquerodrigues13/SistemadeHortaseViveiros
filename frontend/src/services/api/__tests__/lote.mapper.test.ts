import { describe, expect, it } from "vitest";
import type { LoteMudas } from "@/domain/types";
import type { MovimentacaoRespostaApi } from "@/services/api/lotes";
import {
  formularioParaDoacao,
  formularioParaEntradaLote,
  loteDaApi,
  movimentacaoDaApi,
} from "@/services/api/mappers/lote";

const lote: LoteMudas = {
  id: "3",
  codigo: "#3",
  viveiroId: "2",
  especieId: "1",
  quantidadeInicial: 120,
  saldoAtual: 100,
  dataProducao: "2026-11-01",
  criadoPorId: "",
  criadoEm: "",
};

describe("lote mapper", () => {
  it("converte o lote da API e usa o saldo como saldo atual", () => {
    const m = loteDaApi({
      id: 3,
      horta_id: 2,
      horta_nome: "Viveiro",
      especie_id: 1,
      especie_nome: "Couve",
      quantidade_produzida: 120,
      saldo: 100,
      data_producao: "2026-11-01",
    });
    expect(m.id).toBe("3");
    expect(m.codigo).toBe("#3");
    expect(m.viveiroId).toBe("2");
    expect(m.saldoAtual).toBe(100);
  });

  it("monta o corpo do cadastro com números inteiros e ids numéricos", () => {
    expect(
      formularioParaEntradaLote({
        viveiroId: "2",
        especieId: "1",
        quantidade: 120,
        dataProducao: "2026-11-01",
      }),
    ).toEqual({ horta_id: 2, especie_id: 1, quantidade: 120, data_producao: "2026-11-01" });
  });

  it("apara o destinatário da doação", () => {
    expect(
      formularioParaDoacao({ quantidade: 20, destinatario: "  Famílias do bairro  ", data: "2026-12-01" }),
    ).toEqual({ quantidade: 20, destinatario: "Famílias do bairro", data: "2026-12-01" });
  });

  it("mostra 'Outro usuário' quando a API não traz o nome (LGPD) e aceita destinatário nulo", () => {
    const doacao: MovimentacaoRespostaApi = {
      id: 8,
      lote_mudas_id: 3,
      tipo: "doacao",
      quantidade: 20,
      data: "2026-12-01",
      destinatario: null,
      plantio_id: null,
      usuario_id: null,
      usuario_nome: null,
      saldo_apos: 80,
    };
    const m = movimentacaoDaApi(doacao, lote);
    expect(m.responsavelNome).toBe("Outro usuário");
    expect(m.destinoDescricao).toBe("Não informado");
    expect(m.loteId).toBe("3");
    expect(m.viveiroId).toBe("2");
  });

  it("descreve a baixa por plantio com o número do plantio", () => {
    const m = movimentacaoDaApi(
      {
        id: 9,
        lote_mudas_id: 3,
        tipo: "plantio",
        quantidade: 5,
        data: "2026-12-02",
        destinatario: null,
        plantio_id: 7,
        usuario_id: 1,
        usuario_nome: "Maria",
        saldo_apos: 75,
      },
      lote,
    );
    expect(m.tipo).toBe("plantio");
    expect(m.destinoDescricao).toBe("Plantio #7");
    expect(m.plantioDestinoId).toBe("7");
    expect(m.responsavelNome).toBe("Maria");
  });
});
