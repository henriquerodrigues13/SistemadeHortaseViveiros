import type { AlertaOperacional } from "@/domain/types";
import type { AlertaRespostaApi } from "@/services/api/alertas";

const URGENCIAS: AlertaOperacional["urgencia"][] = ["atrasado", "hoje", "proximo"];

/** Converte o alerta da API. O texto de urgência já vem pronto da API. */
export function alertaDaApi(dados: AlertaRespostaApi): AlertaOperacional {
  const irrigacaoId = dados.irrigacao_id == null ? undefined : String(dados.irrigacao_id);
  return {
    id: `alerta-${dados.tipo}-${irrigacaoId ?? dados.plantio_id}`,
    tipo: dados.tipo === "colheita" ? "colheita" : "irrigacao",
    hortaId: String(dados.horta_id),
    hortaNome: dados.horta_nome,
    plantioId: String(dados.plantio_id),
    especieNome: dados.especie_nome,
    // Canteiro não existe na API (plano, 3.5).
    canteiro: "",
    dataPrevista: dados.data_prevista,
    diasDiferenca: dados.dias,
    urgencia: (URGENCIAS as string[]).includes(dados.urgencia)
      ? (dados.urgencia as AlertaOperacional["urgencia"])
      : "proximo",
    textoUrgencia: dados.texto,
    irrigacaoId,
  };
}
