import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { DomainError, type Usuario } from "@/domain/types";
import {
  type CadastroAdministradorApi,
  cadastrarAdministrador as cadastrarAdministradorApi,
  login as loginApi,
  quemSouEu,
} from "@/services/api/auth";
import { usuarioDaApi } from "@/services/api/mappers/usuario";
import {
  DURACAO_SESSAO_MS,
  encerrarSessaoExpirada,
  expiracaoDoJwt,
  lerExpiracao,
  lerToken,
  limparToken,
  salvarSessao,
} from "@/services/api/sessao";

export interface SessionValue {
  /** Usuário logado, no modelo das telas. Null quando não há sessão. */
  user: Usuario | null;
  /** True enquanto a sessão salva ainda está sendo validada na API. */
  loading: boolean;
  login: (email: string, senha: string) => Promise<Usuario>;
  /** Cadastra um administrador e entra com ele em seguida. */
  cadastrarAdministrador: (input: {
    nome: string;
    email: string;
    telefone: string;
    senha: string;
  }) => Promise<Usuario>;
  logout: () => void;
}

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<Usuario | null>(null);
  const [loading, setLoading] = useState(true);

  // Ao abrir o app: valida o token salvo. Vencido, vai ao login (A1.1).
  useEffect(() => {
    let ativo = true;

    async function restaurar() {
      if (!lerToken()) {
        setLoading(false);
        return;
      }
      const expiraEm = lerExpiracao();
      if (expiraEm === null || expiraEm <= Date.now()) {
        encerrarSessaoExpirada(false);
        setLoading(false);
        return;
      }
      try {
        const dados = await quemSouEu();
        if (ativo) setUser(usuarioDaApi(dados));
      } catch {
        // 401 já foi tratado pelo cliente (limpa o token e leva ao login).
        // Outros erros (servidor acordando, rede) deixam a pessoa sem sessão nesta abertura.
        if (ativo) setUser(null);
      } finally {
        if (ativo) setLoading(false);
      }
    }

    void restaurar();
    return () => {
      ativo = false;
    };
  }, []);

  const login = useCallback(async (email: string, senha: string): Promise<Usuario> => {
    const token = await loginApi({ email: email.trim(), senha });
    const expiraEm = expiracaoDoJwt(token.access_token) ?? Date.now() + DURACAO_SESSAO_MS;
    salvarSessao(token.access_token, expiraEm);
    try {
      const dados = await quemSouEu();
      const usuario = usuarioDaApi(dados);
      setUser(usuario);
      return usuario;
    } catch (erro) {
      limparToken();
      throw erro;
    }
  }, []);

  const cadastrarAdministrador = useCallback(
    async (input: { nome: string; email: string; telefone: string; senha: string }): Promise<Usuario> => {
      const entrada: CadastroAdministradorApi = {
        nome: input.nome.trim(),
        email: input.email.trim(),
        senha: input.senha,
        telefone: input.telefone.trim() || null,
      };
      try {
        await cadastrarAdministradorApi(entrada);
      } catch (erro) {
        // E-mail repetido (409) é um erro de campo para o formulário.
        if (erro instanceof DomainError && erro.codigo === "CONFLITO") {
          throw new DomainError(erro.mensagem, { codigo: "CONFLITO", campo: "email" });
        }
        throw erro;
      }
      return login(input.email, input.senha);
    },
    [login],
  );

  const logout = useCallback(() => {
    limparToken();
    setUser(null);
  }, []);

  const value = useMemo<SessionValue>(
    () => ({ user, loading, login, cadastrarAdministrador, logout }),
    [user, loading, login, cadastrarAdministrador, logout],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const contexto = useContext(SessionContext);
  if (!contexto) throw new Error("useSession precisa estar dentro de SessionProvider.");
  return contexto;
}
