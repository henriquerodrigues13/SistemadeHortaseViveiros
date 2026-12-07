import type { Irrigacao, StatusIrrigacao } from "@/domain/types";
import { toIsoDate } from "@/domain/format";

/** RF14: Calcula status exibido da irrigação (pendente vencida = atrasada). */
export function getIrrigationComputedStatus(
  irrigacao: Irrigacao,
  todayIso: string = toIsoDate(),
): StatusIrrigacao {
  if (irrigacao.status === "realizada") return "realizada";
  if (irrigacao.dataPrevista < todayIso) return "atrasada";
  return "pendente";
}
