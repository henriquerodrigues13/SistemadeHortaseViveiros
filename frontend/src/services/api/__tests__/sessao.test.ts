import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  consumirAvisoSessao,
  encerrarSessaoExpirada,
  lerToken,
  salvarToken,
} from "../sessao";

function armazenamentoFalso(): Storage {
  const dados = new Map<string, string>();
  return {
    getItem: (k: string) => (dados.has(k) ? dados.get(k)! : null),
    setItem: (k: string, v: string) => void dados.set(k, String(v)),
    removeItem: (k: string) => void dados.delete(k),
    clear: () => dados.clear(),
    key: () => null,
    get length() {
      return dados.size;
    },
  } as Storage;
}

describe("sessão", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", armazenamentoFalso());
    vi.stubGlobal("sessionStorage", armazenamentoFalso());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("salva e lê o token", () => {
    expect(lerToken()).toBeNull();
    salvarToken("abc");
    expect(lerToken()).toBe("abc");
  });

  it("sessão expirada limpa o token e marca o aviso", () => {
    salvarToken("abc");

    encerrarSessaoExpirada(false);

    expect(lerToken()).toBeNull();
    expect(consumirAvisoSessao()).toBe(true);
  });

  it("o aviso de sessão expirada aparece só uma vez", () => {
    encerrarSessaoExpirada(false);

    expect(consumirAvisoSessao()).toBe(true);
    expect(consumirAvisoSessao()).toBe(false);
  });

  it("sem sessão expirada, não há aviso", () => {
    expect(consumirAvisoSessao()).toBe(false);
  });
});
