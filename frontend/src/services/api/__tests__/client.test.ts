import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DomainError } from "@/domain/types";
import { AVISO_SERVIDOR_LENTO_MS, apiRequest, configurarApiClient } from "../client";

function respostaJson(status: number, corpo: unknown): Response {
  return new Response(corpo === undefined ? null : JSON.stringify(corpo), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("apiRequest", () => {
  let token: string | null;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    token = null;
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    configurarApiClient({
      obterToken: () => token,
      aoExpirarSessao: undefined,
      aoDemorar: undefined,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("envia o token como Bearer e o corpo em JSON", async () => {
    token = "abc.def";
    fetchMock.mockResolvedValueOnce(respostaJson(201, { id: 7 }));

    const resultado = await apiRequest<{ id: number }>("/hortas", {
      method: "POST",
      body: { nome: "Horta Central" },
    });

    expect(resultado).toEqual({ id: 7 });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/hortas$/);
    expect(url).not.toMatch(/api\/v1/);
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer abc.def");
    expect(init.body).toBe(JSON.stringify({ nome: "Horta Central" }));
  });

  it("não envia token em login quando autenticado é false", async () => {
    token = "abc.def";
    fetchMock.mockResolvedValueOnce(respostaJson(200, { access_token: "x" }));

    await apiRequest("/auth/login", { method: "POST", body: {}, autenticado: false });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
  });

  it("monta a query ignorando valores vazios", async () => {
    fetchMock.mockResolvedValueOnce(respostaJson(200, []));

    await apiRequest("/especies", { query: { busca: "alface", incluir_inativas: true, x: undefined } });

    const [url] = fetchMock.mock.calls[0] as [string];
    const parsed = new URL(url);
    expect(parsed.searchParams.get("busca")).toBe("alface");
    expect(parsed.searchParams.get("incluir_inativas")).toBe("true");
    expect(parsed.searchParams.has("x")).toBe(false);
  });

  it("401 com token limpa a sessão via gancho e vira DomainError", async () => {
    token = "expirado";
    const aoExpirarSessao = vi.fn();
    configurarApiClient({ aoExpirarSessao });
    fetchMock.mockResolvedValueOnce(
      respostaJson(401, { codigo: "NAO_AUTENTICADO", mensagem: "Sessão expirada.", campo: null, detalhes: {} }),
    );

    const erro = await apiRequest("/auth/eu").catch((e: unknown) => e);

    expect(aoExpirarSessao).toHaveBeenCalledOnce();
    expect(erro).toBeInstanceOf(DomainError);
    expect((erro as DomainError).codigo).toBe("NAO_AUTENTICADO");
  });

  it("401 de login (sem token) não dispara expiração de sessão", async () => {
    const aoExpirarSessao = vi.fn();
    configurarApiClient({ aoExpirarSessao });
    fetchMock.mockResolvedValueOnce(
      respostaJson(401, { codigo: "NAO_AUTENTICADO", mensagem: "E-mail ou senha inválidos.", campo: null, detalhes: {} }),
    );

    const erro = (await apiRequest("/auth/login", { method: "POST", body: {}, autenticado: false }).catch(
      (e: unknown) => e,
    )) as DomainError;

    expect(aoExpirarSessao).not.toHaveBeenCalled();
    expect(erro.mensagem).toBe("E-mail ou senha inválidos.");
  });

  it("422 de regra de negócio preserva detalhes (capacidade)", async () => {
    fetchMock.mockResolvedValueOnce(
      respostaJson(422, {
        codigo: "REGRA_DE_NEGOCIO",
        mensagem: "Capacidade da horta excedida.",
        campo: "quantidade",
        detalhes: { capacidade_livre: 12 },
      }),
    );

    const erro = (await apiRequest("/plantios", { method: "POST", body: {} }).catch((e: unknown) => e)) as DomainError;

    expect(erro.codigo).toBe("REGRA_DE_NEGOCIO");
    expect(erro.campo).toBe("quantidade");
    expect(erro.detalhes).toEqual({ capacidade_livre: 12 });
  });

  it("422 de validação expõe a lista erros dentro de detalhes", async () => {
    fetchMock.mockResolvedValueOnce(
      respostaJson(422, {
        codigo: "VALIDACAO",
        mensagem: "Há campos inválidos na requisição.",
        campo: "data_inicio",
        erros: [{ campo: "data_inicio", mensagem: "invalid date", tipo: "date" }],
      }),
    );

    const erro = (await apiRequest("/plantios", { method: "POST", body: {} }).catch((e: unknown) => e)) as DomainError;

    expect(erro.codigo).toBe("VALIDACAO");
    expect(erro.campo).toBe("data_inicio");
    expect(erro.detalhes.erros).toEqual([{ campo: "data_inicio", mensagem: "invalid date", tipo: "date" }]);
  });

  it("resposta de erro sem JSON vira ERRO_HTTP", async () => {
    fetchMock.mockResolvedValueOnce(new Response("<html>502</html>", { status: 502 }));

    const erro = (await apiRequest("/hortas").catch((e: unknown) => e)) as DomainError;

    expect(erro.codigo).toBe("ERRO_HTTP");
    expect(erro.mensagem).toBe("Erro ao comunicar com o servidor.");
  });

  it("falha de rede vira DomainError REDE", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));

    const erro = (await apiRequest("/hortas").catch((e: unknown) => e)) as DomainError;

    expect(erro).toBeInstanceOf(DomainError);
    expect(erro.codigo).toBe("REDE");
  });

  it("204 retorna undefined", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));

    await expect(apiRequest("/plantios/1", { method: "DELETE" })).resolves.toBeUndefined();
  });

  it("avisa uma vez quando a chamada demora", async () => {
    vi.useFakeTimers();
    const aoDemorar = vi.fn();
    configurarApiClient({ aoDemorar });
    fetchMock.mockImplementationOnce(
      () => new Promise<Response>((resolve) => setTimeout(() => resolve(respostaJson(200, {})), AVISO_SERVIDOR_LENTO_MS + 1000)),
    );

    const chamada = apiRequest("/hortas");
    await vi.advanceTimersByTimeAsync(AVISO_SERVIDOR_LENTO_MS + 1500);
    await chamada;

    expect(aoDemorar).toHaveBeenCalledOnce();
  });

  it("não avisa quando a chamada é rápida", async () => {
    const aoDemorar = vi.fn();
    configurarApiClient({ aoDemorar });
    fetchMock.mockResolvedValueOnce(respostaJson(200, {}));

    await apiRequest("/hortas");

    expect(aoDemorar).not.toHaveBeenCalled();
  });
});
