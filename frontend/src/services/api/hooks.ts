import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Especie, Horta } from "@/domain/types";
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
