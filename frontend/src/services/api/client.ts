import { DomainError } from "@/domain/types";

/**
 * Única porta de saída para a rede (plano, seção 2).
 * A base é a origem da API, sem prefixo: /auth/login, /hortas, ...
 */
export const API_BASE_URL = (import.meta.env.VITE_API_URL ?? "http://localhost:8000").replace(
  /\/+$/,
  "",
);

/** Após este tempo sem resposta, avisa que o servidor pode estar acordando (Render gratuito). */
export const AVISO_SERVIDOR_LENTO_MS = 4000;

type ValorQuery = string | number | boolean | null | undefined;

export interface OpcoesRequisicao {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  query?: Record<string, ValorQuery>;
  /** Envia o token salvo. Padrão: true. Login e cadastro usam false. */
  autenticado?: boolean;
  signal?: AbortSignal;
}

interface Ganchos {
  obterToken: () => string | null;
  /** Chamado quando a API responde 401 para uma requisição que levava token. */
  aoExpirarSessao?: () => void;
  /** Chamado uma vez quando a requisição passa de AVISO_SERVIDOR_LENTO_MS. */
  aoDemorar?: () => void;
}

let ganchos: Ganchos = { obterToken: () => null };

/** Liga o cliente à sessão. Chamado uma vez, na inicialização do app. */
export function configurarApiClient(novos: Partial<Ganchos>): void {
  ganchos = { ...ganchos, ...novos };
}

function montarUrl(path: string, query?: Record<string, ValorQuery>): string {
  const url = new URL(`${API_BASE_URL}${path}`);
  if (query) {
    for (const [chave, valor] of Object.entries(query)) {
      if (valor === undefined || valor === null || valor === "") continue;
      url.searchParams.set(chave, String(valor));
    }
  }
  return url.toString();
}

async function lerJson(resposta: Response): Promise<unknown> {
  const texto = await resposta.text();
  if (!texto) return null;
  try {
    return JSON.parse(texto) as unknown;
  } catch {
    return null;
  }
}

interface PayloadErro {
  codigo?: string;
  mensagem?: string;
  campo?: string | null;
  detalhes?: Record<string, unknown>;
  erros?: unknown[];
}

export async function apiRequest<T>(path: string, opcoes: OpcoesRequisicao = {}): Promise<T> {
  const { method = "GET", body, query, autenticado = true, signal } = opcoes;
  const token = autenticado ? ganchos.obterToken() : null;

  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;

  const aviso = setTimeout(() => ganchos.aoDemorar?.(), AVISO_SERVIDOR_LENTO_MS);

  let resposta: Response;
  try {
    resposta = await fetch(montarUrl(path, query), {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (erro) {
    if (erro instanceof DOMException && erro.name === "AbortError") throw erro;
    throw new DomainError("Não foi possível conectar ao servidor.", { codigo: "REDE" });
  } finally {
    clearTimeout(aviso);
  }

  if (resposta.status === 204) return undefined as T;

  const dados = await lerJson(resposta);

  if (!resposta.ok) {
    const payload = (dados ?? {}) as PayloadErro;
    const naoJson = dados === null;

    if (resposta.status === 401 && token) {
      ganchos.aoExpirarSessao?.();
    }

    const detalhes: Record<string, unknown> = { ...(payload.detalhes ?? {}) };
    if (Array.isArray(payload.erros)) detalhes.erros = payload.erros;

    throw new DomainError(
      naoJson || !payload.mensagem
        ? "Erro ao comunicar com o servidor."
        : payload.mensagem,
      {
        codigo: naoJson ? "ERRO_HTTP" : (payload.codigo ?? "ERRO_HTTP"),
        campo: payload.campo ?? null,
        detalhes,
      },
    );
  }

  return dados as T;
}
