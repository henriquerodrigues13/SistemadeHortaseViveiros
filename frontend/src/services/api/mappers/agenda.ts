import type { Irrigacao } from "@/domain/types";
import type { CronogramaRespostaApi, HistoricoIrrigacaoApi } from "@/services/api/irrigacoes";

type EventoApi = CronogramaRespostaApi["eventos"][number];

export type TipoEventoAgenda = "irrigacao" | "plantio" | "colheita_prevista";

/** Evento do cronograma da API, com a horta de onde veio. */
export interface EventoAgenda {
  tipo: TipoEventoAgenda;
  data: string;
  hortaId: string;
  plantioId: string;
  especieId: string;
  especieNome: string;
  quantidade: number;
  irrigacaoId?: string;
  turno?: string;
  /** Status da irrigação calculado pela API (pendente, realizada ou atrasada). */
  status?: string;
  dataRealizada?: string;
  usuarioNome?: string;
}

export function eventoDaApi(evento: EventoApi, hortaId: number): EventoAgenda {
  return {
    tipo: evento.tipo as TipoEventoAgenda,
    data: evento.data,
    hortaId: String(hortaId),
    plantioId: String(evento.plantio_id),
    especieId: String(evento.especie_id),
    especieNome: evento.especie_nome,
    quantidade: evento.quantidade,
    irrigacaoId: evento.irrigacao_id == null ? undefined : String(evento.irrigacao_id),
    turno: evento.turno ?? undefined,
    status: evento.status ?? undefined,
    dataRealizada: evento.data_realizada ?? undefined,
    usuarioNome: evento.usuario_nome ?? undefined,
  };
}

/** Irrigação realizada do histórico. Sem hora: a API não a informa. */
export function historicoDaApi(item: HistoricoIrrigacaoApi, hortaId: number): Irrigacao {
  return {
    id: String(item.irrigacao_id),
    plantioId: String(item.plantio_id),
    hortaId: String(hortaId),
    dataPrevista: item.data_prevista,
    status: "realizada",
    dataRealizada: item.data_realizada,
    realizadaPorNome: item.usuario_nome ?? undefined,
  };
}
