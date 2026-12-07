/**
 * Contas de demonstração (A1.5). O botão de acesso rápido preenche e-mail e senha.
 * As contas são criadas pelo seed do backend (tarefa B3); as credenciais vêm de variáveis
 * VITE_DEMO_* para não ficarem fixas no código. Sem a variável, o botão fica desabilitado.
 */
export interface ContaDemo {
  rotulo: string;
  resumo: string;
  email: string;
  senha: string;
  configurada: boolean;
}

function conta(rotulo: string, resumo: string, email?: string, senha?: string): ContaDemo {
  return {
    rotulo,
    resumo,
    email: email ?? "",
    senha: senha ?? "",
    configurada: Boolean(email && senha),
  };
}

export const CONTAS_DEMO: ContaDemo[] = [
  conta(
    "Christophe · Administrador Hoot",
    "Acesso global ao sistema, parâmetros RNF, auditoria e suporte.",
    import.meta.env.VITE_DEMO_ROOT_EMAIL,
    import.meta.env.VITE_DEMO_ROOT_SENHA,
  ),
  conta(
    "Lucas Miranda · Administrador",
    "Gerencia suas hortas, viveiro, espécies e responsáveis.",
    import.meta.env.VITE_DEMO_ADM_EMAIL,
    import.meta.env.VITE_DEMO_ADM_SENHA,
  ),
  conta(
    "Elias · Responsável (Horta)",
    "Opera o dia a dia da Horta Bairro Brasília (plantio, rega, colheita).",
    import.meta.env.VITE_DEMO_REP_EMAIL,
    import.meta.env.VITE_DEMO_REP_SENHA,
  ),
];
