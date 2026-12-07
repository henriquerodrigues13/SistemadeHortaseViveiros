import { describe, expect, it } from "vitest";
import type { UsuarioRespostaApi } from "../auth";
import { perfilDaApi, usuarioDaApi } from "../mappers/usuario";

/** Exemplo no formato real de GET /auth/eu (UsuarioResposta). */
const admin: UsuarioRespostaApi = {
  id: 2,
  nome: "Lucas Miranda",
  email: "lucas@cameta.org.br",
  telefone: "(91) 99100-0000",
  tipo_perfil: "adm",
};

describe("perfilDaApi", () => {
  it("traduz root, adm e rep para os perfis das telas", () => {
    expect(perfilDaApi("root")).toBe("hoot");
    expect(perfilDaApi("adm")).toBe("admin");
    expect(perfilDaApi("rep")).toBe("responsavel");
  });

  it("perfil desconhecido cai no de menor permissão", () => {
    expect(perfilDaApi("novo_perfil")).toBe("responsavel");
  });
});

describe("usuarioDaApi", () => {
  it("converte id numérico em texto e traduz o perfil", () => {
    const usuario = usuarioDaApi(admin);

    expect(usuario.id).toBe("2");
    expect(usuario.perfil).toBe("admin");
    expect(usuario.nome).toBe("Lucas Miranda");
    expect(usuario.email).toBe("lucas@cameta.org.br");
    expect(usuario.telefone).toBe("(91) 99100-0000");
    expect(usuario.ativo).toBe(true);
  });

  it("telefone nulo vira texto vazio", () => {
    const usuario = usuarioDaApi({ ...admin, telefone: null });

    expect(usuario.telefone).toBe("");
  });

  it("root vira perfil hoot", () => {
    expect(usuarioDaApi({ ...admin, tipo_perfil: "root" }).perfil).toBe("hoot");
  });
});
