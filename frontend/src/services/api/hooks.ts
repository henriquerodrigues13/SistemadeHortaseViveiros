import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Especie, Horta, Irrigacao, LoteMudas, Plantio } from "@/domain/types";
import {
  atualizarEspecie,
  criarEspecie,
  excluirEspecie,
  inativarEspecie,
  listarEspecies,
  type FiltrosEspeciesApi,
} from "./especies";
import { atualizarHorta, criarHorta, excluirHorta, inativarHorta, listarHortas } from "./hortas";
import {
  cronogramaDaHorta,
  desfazerIrrigacao,
  historicoDaHorta,
  PERIODO_COMPLETO,
  realizarIrrigacao,
} from "./irrigacoes";
import { listarLotes } from "./lotes";
import { atualizarPlantio, criarPlantio, excluirPlantio, obterPlantio } from "./plantios";
import {
  type EventoAgenda,
  eventoDaApi,
  historicoDaApi,
} from "./mappers/agenda";
import { loteDaApi } from "./mappers/lote";
import {
  type FormularioPlantio,
  formularioParaEntradaPlantio,
  plantioDaApi,
} from "./mappers/plantio";
import {
  type FormularioEspecie,
  especieDaApi,
  formularioParaAtualizacaoEspecie,
  formularioParaEntradaEspecie,
} from "./mappers/especie";
import {
  type FormularioHorta,
  formularioParaAtualizacaoHorta,
  formularioParaEntradaHorta,
  hortaDaApi,
} from "./mappers/horta";

const CHAVE_HORTAS = ["hortas"] as const;
const CHAVE_ESPECIES = ["especies"] as const;
const CHAVE_AGENDA = ["agenda"] as const;
const CHAVE_LOTES = ["lotes"] as const;

/** Hortas ativas, já no modelo das telas (a API não lista inativas). */
export function useHortas() {
  return useQuery({
    queryKey: CHAVE_HORTAS,
    queryFn: async (): Promise<Horta[]> => (await listarHortas()).map(hortaDaApi),
  });
}

/** Cria a horta (sem `editando`) ou aplica só as mudanças (com `editando`). */
export function useSalvarHorta(editando: Horta | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (form: FormularioHorta): Promise<Horta> => {
      if (!editando) return hortaDaApi(await criarHorta(formularioParaEntradaHorta(form)));
      const alteracao = formularioParaAtualizacaoHorta(editando, form);
      // Nada mudou: não há o que enviar.
      if (Object.keys(alteracao).length === 0) return editando;
      return hortaDaApi(await atualizarHorta(editando.id, alteracao));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: CHAVE_HORTAS }),
  });
}

export function useInativarHorta() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => inativarHorta(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: CHAVE_HORTAS }),
  });
}

export function useExcluirHorta() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => excluirHorta(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: CHAVE_HORTAS }),
  });
}

/** Catálogo de espécies. Inativas só entram com `incluirInativas`. */
export function useEspecies(filtros: FiltrosEspeciesApi = {}) {
  const busca = filtros.busca?.trim() ?? "";
  const incluirInativas = filtros.incluirInativas ?? false;
  return useQuery({
    queryKey: [...CHAVE_ESPECIES, busca, incluirInativas],
    queryFn: async (): Promise<Especie[]> =>
      (await listarEspecies({ busca, incluirInativas })).map(especieDaApi),
  });
}

export function useSalvarEspecie(editando: Especie | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (form: FormularioEspecie): Promise<Especie> => {
      const resposta = editando
        ? await atualizarEspecie(editando.id, formularioParaAtualizacaoEspecie(form))
        : await criarEspecie(formularioParaEntradaEspecie(form));
      return especieDaApi(resposta);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: CHAVE_ESPECIES }),
  });
}

/** Inativa (PATCH) ou reativa (PUT `ativo: true`), conforme o estado atual. */
export function useAlternarEspecie() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (especie: Especie): Promise<Especie> => {
      const resposta = especie.ativa
        ? await inativarEspecie(especie.id)
        : await atualizarEspecie(especie.id, { ativo: true });
      return especieDaApi(resposta);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: CHAVE_ESPECIES }),
  });
}

export function useInativarEspecie() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string): Promise<Especie> => especieDaApi(await inativarEspecie(id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: CHAVE_ESPECIES }),
  });
}

export function useExcluirEspecie() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => excluirEspecie(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: CHAVE_ESPECIES }),
  });
}

/** Agenda de todas as hortas: plantios (com situação), eventos do cronograma e histórico de regas. */
export interface Agenda {
  plantios: Plantio[];
  eventos: EventoAgenda[];
  /** Irrigações previstas e realizadas, no formato usado pelas barras de fenologia. */
  irrigacoes: Irrigacao[];
  historico: Irrigacao[];
}

/**
 * A API não lista plantios: a agenda percorre as hortas, lê o cronograma e o histórico
 * de cada uma e busca os plantios encontrados.
 */
export function useAgenda() {
  return useQuery({
    queryKey: CHAVE_AGENDA,
    queryFn: async (): Promise<Agenda> => {
      const hortas = await listarHortas();
      const porHorta = await Promise.all(
        hortas.map(async (h) => {
          const [cronograma, historico] = await Promise.all([
            cronogramaDaHorta(h.id, PERIODO_COMPLETO.inicio, PERIODO_COMPLETO.fim),
            historicoDaHorta(h.id, PERIODO_COMPLETO.inicio, PERIODO_COMPLETO.fim),
          ]);
          return {
            eventos: cronograma.eventos.map((e) => eventoDaApi(e, h.id)),
            historico: historico.map((x) => historicoDaApi(x, h.id)),
          };
        }),
      );
      const eventos = porHorta.flatMap((x) => x.eventos);
      const historico = porHorta.flatMap((x) => x.historico);
      const ids = [...new Set(eventos.filter((e) => e.tipo === "plantio").map((e) => e.plantioId))];
      const plantios = await Promise.all(
        ids.map(async (id) => plantioDaApi(await obterPlantio(Number(id)))),
      );
      const irrigacoes: Irrigacao[] = eventos
        .filter((e) => e.tipo === "irrigacao" && e.irrigacaoId)
        .map((e) => ({
          id: e.irrigacaoId!,
          plantioId: e.plantioId,
          hortaId: e.hortaId,
          dataPrevista: e.data,
          status: e.status === "realizada" ? "realizada" : "pendente",
          dataRealizada: e.dataRealizada,
          realizadaPorNome: e.usuarioNome,
        }));
      return { plantios, eventos, irrigacoes, historico };
    },
  });
}

export function useLotes() {
  return useQuery({
    queryKey: CHAVE_LOTES,
    queryFn: async (): Promise<LoteMudas[]> => (await listarLotes()).map(loteDaApi),
  });
}

/** Invalida a agenda e as hortas: plantios mudam a ocupação das hortas. */
function invalidarPlantios(qc: ReturnType<typeof useQueryClient>) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: CHAVE_AGENDA }),
    qc.invalidateQueries({ queryKey: CHAVE_HORTAS }),
    qc.invalidateQueries({ queryKey: CHAVE_LOTES }),
  ]);
}

export function useCriarPlantio() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (form: FormularioPlantio): Promise<Plantio> =>
      plantioDaApi(await criarPlantio(formularioParaEntradaPlantio(form))),
    onSuccess: () => invalidarPlantios(qc),
  });
}

export function useAlterarDataPlantio() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, dataPlantio }: { id: string; dataPlantio: string }): Promise<Plantio> =>
      plantioDaApi(await atualizarPlantio(Number(id), { data_plantio: dataPlantio })),
    onSuccess: () => invalidarPlantios(qc),
  });
}

export function useExcluirPlantio() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => excluirPlantio(Number(id)),
    onSuccess: () => invalidarPlantios(qc),
  });
}

export function useRealizarIrrigacao() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => realizarIrrigacao(Number(id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: CHAVE_AGENDA }),
  });
}

export function useDesfazerIrrigacao() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => desfazerIrrigacao(Number(id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: CHAVE_AGENDA }),
  });
}
