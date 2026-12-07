import type {
  DestinoColheita,
  NecessidadeAgua,
  NecessidadeLuz,
  PerfilUsuario,
  SituacaoPlantio,
  StatusIrrigacao,
  TipoEspecie,
  TipoUnidade,
  UnidadeColheita,
} from "./types";

export const PERFIL_LABEL: Record<PerfilUsuario, string> = {
  hoot: "Administrador Hoot",
  admin: "Administrador",
  responsavel: "Responsável",
};

export const TIPO_UNIDADE_LABEL: Record<TipoUnidade, string> = {
  horta: "Horta Comunitária",
  viveiro: "Viveiro de Mudas",
};

export const TIPO_ESPECIE_LABEL: Record<TipoEspecie, string> = {
  hortalica: "Hortaliça",
  erva_medicinal: "Erva medicinal",
  frutifera: "Frutífera",
  arvore_nativa: "Árvore nativa",
  tempero: "Tempero",
  outro: "Outro",
};

export const AGUA_LABEL: Record<NecessidadeAgua, string> = {
  alta: "Alta (diária)",
  media: "Média (a cada 2 dias)",
  baixa: "Baixa (a cada 4 dias)",
};

export const LUZ_LABEL: Record<NecessidadeLuz, string> = {
  sol_pleno: "Sol pleno",
  meia_sombra: "Meia-sombra",
  sombra: "Sombra",
};

export const SITUACAO_PLANTIO_LABEL: Record<SituacaoPlantio, string> = {
  em_andamento: "Em andamento",
  colhido_parcialmente: "Colhido parcialmente",
  colhido: "Colhido",
};

export const STATUS_IRRIGACAO_LABEL: Record<StatusIrrigacao, string> = {
  pendente: "Pendente",
  realizada: "Realizada",
  atrasada: "Atrasada",
};

export const UNIDADE_COLHEITA_LABEL: Record<UnidadeColheita, string> = {
  kg: "kg",
  macos: "maços",
  unidades: "unidades",
  caixas: "caixas",
};

export const DESTINO_COLHEITA_LABEL: Record<DestinoColheita, string> = {
  consumo_comunitario: "Consumo comunitário",
  doacao_familias: "Doação a famílias",
  merenda_escolar: "Merenda escolar",
  feira_solidaria: "Feira solidária",
  banco_sementes: "Banco de sementes",
};
