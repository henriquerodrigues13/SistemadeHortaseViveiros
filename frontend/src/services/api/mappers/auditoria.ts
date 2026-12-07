import type { RegistroAuditoriaRespostaApi } from "@/services/api/auditoria";

/** Registro de auditoria no formato da tela. */
export interface RegistroAuditoriaTela {
  id: string;
  /** Id do registro afetado (ex.: id do plantio), como texto. */
  entidadeId: string;
  /** Data e hora em UTC, com o fuso explícito (ISO 8601). */
  dataHoraUtc: string;
  usuarioNome: string;
  entidade: "plantio" | "irrigacao" | "outro";
  operacao: "criar" | "alterar" | "remover" | "outro";
  resumo: string;
}

export const ENTIDADE_LABEL: Record<RegistroAuditoriaTela["entidade"], string> = {
  plantio: "Plantio",
  irrigacao: "Irrigação",
  outro: "Registro",
};

export const OPERACAO_LABEL: Record<RegistroAuditoriaTela["operacao"], string> = {
  criar: "Criação",
  alterar: "Alteração",
  remover: "Remoção",
  outro: "Operação",
};

/**
 * A API devolve `data_hora` em UTC, às vezes sem o indicador de fuso.
 * Sem indicador, tratamos como UTC.
 */
function comFusoUtc(iso: string): string {
  return /(Z|[+-]\d{2}:?\d{2})$/i.test(iso) ? iso : `${iso}Z`;
}

export function auditoriaDaApi(dados: RegistroAuditoriaRespostaApi): RegistroAuditoriaTela {
  const entidade = dados.entidade === "plantio" || dados.entidade === "irrigacao" ? dados.entidade : "outro";
  const operacao =
    dados.operacao === "criar" || dados.operacao === "alterar" || dados.operacao === "remover"
      ? dados.operacao
      : "outro";
  const detalhes = dados.detalhes?.trim();
  return {
    id: String(dados.id),
    entidadeId: String(dados.id_registro),
    dataHoraUtc: comFusoUtc(dados.data_hora),
    usuarioNome: dados.usuario_nome,
    entidade,
    operacao,
    resumo: detalhes || `${OPERACAO_LABEL[operacao]} de ${ENTIDADE_LABEL[entidade].toLowerCase()} #${dados.id_registro}`,
  };
}

/** Diferença fixa de UTC-3 exibida nas telas (plano, seção 3.1). */
const DESLOCAMENTO_EXIBICAO_HORAS = -3;

/** Formata a data e hora de UTC para UTC-3: "dd/mm/aaaa HH:mm". */
export function formatarDataHoraUtcMenos3(dataHoraUtc: string): string {
  const ms = Date.parse(dataHoraUtc);
  if (Number.isNaN(ms)) return dataHoraUtc;
  const d = new Date(ms + DESLOCAMENTO_EXIBICAO_HORAS * 60 * 60 * 1000);
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mi = String(d.getUTCMinutes()).padStart(2, "0");
  return `${dd}/${mm}/${d.getUTCFullYear()} ${hh}:${mi}`;
}
