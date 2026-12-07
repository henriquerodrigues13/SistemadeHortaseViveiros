/**
 * Guarda do token de acesso, da data de expiração e do aviso de sessão expirada.
 * O token fica em localStorage (aceito na demonstração; plano, seção 8).
 * O aviso passa por sessionStorage para sobreviver ao redirecionamento ao login.
 */

const CHAVE_TOKEN = "semeia_token";
const CHAVE_EXPIRA = "semeia_token_expira";
const CHAVE_AVISO = "semeia_aviso_sessao";

/** Duração padrão do token no backend (JWT_EXPIRA_MINUTOS). Usada se o JWT não tiver `exp`. */
export const DURACAO_SESSAO_MS = 60 * 60 * 1000;

export function lerToken(): string | null {
  return globalThis.localStorage?.getItem(CHAVE_TOKEN) ?? null;
}

/** Data de expiração em milissegundos, ou null se não houver. */
export function lerExpiracao(): number | null {
  const bruto = globalThis.localStorage?.getItem(CHAVE_EXPIRA);
  if (!bruto) return null;
  const valor = Number(bruto);
  return Number.isFinite(valor) ? valor : null;
}

/** Lê o claim `exp` de um JWT (sem verificar assinatura: isso é papel da API). */
export function expiracaoDoJwt(token: string): number | null {
  try {
    const partes = token.split(".");
    if (partes.length < 2) return null;
    const base64 = partes[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const payload = JSON.parse(atob(padded)) as { exp?: unknown };
    return typeof payload.exp === "number" ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

export function salvarSessao(token: string, expiraEm: number): void {
  globalThis.localStorage?.setItem(CHAVE_TOKEN, token);
  globalThis.localStorage?.setItem(CHAVE_EXPIRA, String(expiraEm));
}

export function limparToken(): void {
  globalThis.localStorage?.removeItem(CHAVE_TOKEN);
  globalThis.localStorage?.removeItem(CHAVE_EXPIRA);
}

/**
 * Chamado pelo cliente quando a API responde 401 para uma requisição autenticada,
 * e pela sessão ao abrir o app com token vencido: apaga o token, marca o aviso e leva ao login.
 */
export function encerrarSessaoExpirada(redirecionar = true): void {
  limparToken();
  globalThis.sessionStorage?.setItem(CHAVE_AVISO, "expirada");
  if (redirecionar && typeof window !== "undefined") {
    window.location.replace("/login");
  }
}

/** Retorna true uma única vez se o usuário veio de uma sessão expirada. */
export function consumirAvisoSessao(): boolean {
  const storage = globalThis.sessionStorage;
  if (!storage || storage.getItem(CHAVE_AVISO) === null) return false;
  storage.removeItem(CHAVE_AVISO);
  return true;
}
