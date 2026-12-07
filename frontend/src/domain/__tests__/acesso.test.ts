import { describe, expect, it } from "vitest";
import { canAccessFeature } from "../acesso";
import type { PerfilUsuario, Usuario } from "../types";

function usuario(perfil: PerfilUsuario): Usuario {
  return {
    id: `${perfil}-1`,
    nome: perfil,
    email: `${perfil}@exemplo.org`,
    telefone: "",
    perfil,
    senhaHash: "",
    ativo: true,
    criadoEm: "",
  };
}

const root = usuario("hoot");
const admin = usuario("admin");
const responsavel = usuario("responsavel");

describe("controle de acesso por perfil (espelha o backend)", () => {
  it("só o administrador cria ou altera hortas", () => {
    expect(canAccessFeature(admin, "hortas_gerenciar").allowed).toBe(true);
    expect(canAccessFeature(root, "hortas_gerenciar").allowed).toBe(false);
    expect(canAccessFeature(responsavel, "hortas_gerenciar").allowed).toBe(false);
  });

  it("Root tem motivo próprio ao tentar cadastrar horta", () => {
    expect(canAccessFeature(root, "hortas_gerenciar").motivo).toMatch(/consulta/);
  });

  it("só o administrador cria responsáveis; Root pode ver a lista de usuários", () => {
    expect(canAccessFeature(admin, "responsaveis_criar").allowed).toBe(true);
    expect(canAccessFeature(root, "responsaveis_criar").allowed).toBe(false);
    expect(canAccessFeature(responsavel, "responsaveis_criar").allowed).toBe(false);
    expect(canAccessFeature(root, "usuarios_gerenciar").allowed).toBe(true);
  });

  it("responsável não acessa auditoria; administrador e Root acessam", () => {
    expect(canAccessFeature(responsavel, "auditoria").allowed).toBe(false);
    expect(canAccessFeature(admin, "auditoria").allowed).toBe(true);
    expect(canAccessFeature(root, "auditoria").allowed).toBe(true);
  });

  it("responsável não acessa usuários; plantios continuam liberados", () => {
    expect(canAccessFeature(responsavel, "usuarios_gerenciar").allowed).toBe(false);
    expect(canAccessFeature(responsavel, "plantios").allowed).toBe(true);
  });

  it("sem usuário, nada é permitido", () => {
    expect(canAccessFeature(null, "plantios").allowed).toBe(false);
  });
});
