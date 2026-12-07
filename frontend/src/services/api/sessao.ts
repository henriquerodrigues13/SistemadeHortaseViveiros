/**
 * Guarda do token de acesso e tratamento de sessão expirada (A0.5).
 * O token fica em localStorage (aceito na demonstração, expira em 60 min; plano, seção 8).
 * O aviso de expiração passa por sessionStorage para sobreviver ao redirecionamento.
 */

const CHAVE_TOKEN = "semeia_token";
const CHAVE_AVISO = "semeia_aviso_sessao";

export function lerToken(): string | null {
  return globalThis.localStorage?.getItem(CHAVE_TOKEN) ?? null;
}

export function salvarToken(token: string): void {
  globalThis.localStorage?.setItem(CHAVE_TOKEN, token);
}

export function limparToken(): void {
  globalThis.localStorage?.removeItem(CHAVE_TOKEN);
}

/**
 * Chamado pelo cliente quando a API responde 401 para uma requisição autenticada:
 * apaga o token, marca o aviso de "sessão expirada" e leva ao login.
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
