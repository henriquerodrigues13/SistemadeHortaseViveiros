import type { Horta, TipoUnidade } from "@/domain/types";
import type {
  HortaAtualizacaoApi,
  HortaEntradaApi,
  HortaRespostaApi,
} from "@/services/api/hortas";

/** Campos do formulário de horta, na forma que a tela usa. */
export interface FormularioHorta {
  nome: string;
  tipoUnidade: TipoUnidade;
  localizacao: string;
  areaM2: number;
  capacidadePlantas: number;
  notificacaoEmailAtiva: boolean;
}

/** Converte a horta da API para o modelo das telas. */
export function hortaDaApi(dados: HortaRespostaApi): Horta {
  return {
    id: String(dados.id),
    // A API não tem código amigável: mostramos o id no lugar (plano, seção 3.5).
    codigo: `#${dados.id}`,
    nome: dados.nome,
    tipoUnidade: dados.tipo === "viveiro" ? "viveiro" : "horta",
    localizacao: dados.localizacao,
    areaM2: dados.area,
    capacidadePlantas: dados.capacidade_plantas,
    // A API não expõe o administrador dono nem o responsável principal.
    adminId: "",
    notificacaoEmailAtiva: dados.notificacao_email,
    ativa: dados.ativo,
    criadoEm: "",
    ocupacao: dados.ocupacao,
    capacidadeLivre: dados.capacidade_livre,
  };
}

/** Corpo do POST /hortas a partir do formulário. */
export function formularioParaEntradaHorta(f: FormularioHorta): HortaEntradaApi {
  return {
    nome: f.nome.trim(),
    localizacao: f.localizacao.trim(),
    area: f.areaM2,
    capacidade_plantas: f.capacidadePlantas,
    tipo: f.tipoUnidade,
    notificacao_email: f.notificacaoEmailAtiva,
  };
}

/** Corpo do PUT /hortas/{id}: só os campos que mudaram (atualização parcial). */
export function formularioParaAtualizacaoHorta(
  original: Horta,
  f: FormularioHorta,
): HortaAtualizacaoApi {
  const alteracao: HortaAtualizacaoApi = {};
  if (f.nome.trim() !== original.nome) alteracao.nome = f.nome.trim();
  if (f.localizacao.trim() !== original.localizacao) alteracao.localizacao = f.localizacao.trim();
  if (f.areaM2 !== original.areaM2) alteracao.area = f.areaM2;
  if (f.capacidadePlantas !== original.capacidadePlantas) {
    alteracao.capacidade_plantas = f.capacidadePlantas;
  }
  if (f.tipoUnidade !== original.tipoUnidade) alteracao.tipo = f.tipoUnidade;
  if (f.notificacaoEmailAtiva !== original.notificacaoEmailAtiva) {
    alteracao.notificacao_email = f.notificacaoEmailAtiva;
  }
  return alteracao;
}

/** Percentual da barra de uso, a partir dos números da API. */
export function percentualOcupacao(horta: Pick<Horta, "ocupacao" | "capacidadePlantas">): number {
  if (horta.capacidadePlantas <= 0) return 0;
  return Math.min(100, Math.round(((horta.ocupacao ?? 0) / horta.capacidadePlantas) * 100));
}
