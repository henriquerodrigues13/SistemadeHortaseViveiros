import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  consumirAvisoSessao,
  encerrarSessaoExpirada,
  expiracaoDoJwt,
  lerExpiracao,
  lerToken,
  salvarSessao,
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

/** JWT de teste (assinatura fictícia): só o payload importa para a leitura de `exp`. */
function jwtComExp(exp: number): string {
  const b64 = (obj: unknown) =>
    btoa(JSON.stringify(obj)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
  return `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: "1", exp })}.assinatura`;
}

describe("sessão", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", armazenamentoFalso());
    vi.stubGlobal("sessionStorage", armazenamentoFalso());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("salva token e expiração e lê os dois", () => {
    expect(lerToken()).toBeNull();
    salvarSessao("abc", 1_000);
    expect(lerToken()).toBe("abc");
    expect(lerExpiracao()).toBe(1_000);
  });

  it("lê o claim exp de um JWT em milissegundos", () => {
    const token = jwtComExp(1_800_000_000);
    expect(expiracaoDoJwt(token)).toBe(1_800_000_000_000);
  });

  it("JWT malformado ou sem exp devolve null", () => {
    expect(expiracaoDoJwt("nao-e-jwt")).toBeNull();
    expect(expiracaoDoJwt(`a.${btoa("{}")}.c`)).toBeNull();
  });

  it("sessão expirada limpa token e expiração e marca o aviso", () => {
    salvarSessao("abc", 1_000);

    encerrarSessaoExpirada(false);

    expect(lerToken()).toBeNull();
    expect(lerExpiracao()).toBeNull();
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
