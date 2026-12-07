export type PerfilUsuario = "hoot" | "admin" | "responsavel";

export type TipoUnidade = "horta" | "viveiro";

export type TipoEspecie =
  | "hortalica"
  | "erva_medicinal"
  | "frutifera"
  | "arvore_nativa"
  | "tempero"
  | "outro";

export type NecessidadeAgua = "alta" | "media" | "baixa";

export type NecessidadeLuz = "sol_pleno" | "meia_sombra" | "sombra";

export type SituacaoPlantio = "em_andamento" | "colhido_parcialmente" | "colhido";

export type StatusIrrigacao = "pendente" | "realizada" | "atrasada";

export type UnidadeColheita = "kg" | "macos" | "unidades" | "caixas";

export type DestinoColheita =
  | "consumo_comunitario"
  | "doacao_familias"
  | "merenda_escolar"
  | "feira_solidaria"
  | "banco_sementes";

export type TipoMovimentacaoMuda = "plantio" | "doacao";

export type FeatureKey =
  | "dashboard"
  | "cronograma"
  | "plantios"
  | "colheitas"
  | "alertas"
  | "viveiro"
  | "especies"
  | "especies_gerenciar"
  | "educacao"
  | "hortas"
  | "hortas_gerenciar"
  | "usuarios_gerenciar"
  | "responsaveis_criar"
  | "auditoria"
  | "suporte_hoot";

export interface ApiErrorPayload {
  codigo: string;
  mensagem: string;
  campo?: string | null;
  detalhes?: Record<string, unknown>;
}

export class DomainError extends Error {
  readonly codigo: string;
  readonly campo: string | null;
  readonly detalhes: Record<string, unknown>;

  constructor(
    mensagem: string,
    options?: {
      codigo?: string;
      campo?: string | null;
      detalhes?: Record<string, unknown>;
    },
  ) {
    super(mensagem);
    this.name = "DomainError";
    this.codigo = options?.codigo ?? "REGRA_DE_NEGOCIO";
    this.campo = options?.campo ?? null;
    this.detalhes = options?.detalhes ?? {};
  }

  toPayload(): ApiErrorPayload {
    return {
      codigo: this.codigo,
      mensagem: this.mensagem,
      campo: this.campo,
      detalhes: this.detalhes,
    };
  }

  get mensagem(): string {
    return this.message;
  }
}

export interface Usuario {
  id: string;
  nome: string;
  email: string;
  telefone: string;
  perfil: PerfilUsuario;
  senhaHash: string;
  ativo: boolean;
  /** Admin que cadastrou o responsável (RF04). */
  criadoPorAdminId?: string;
  /** Horta/viveiro vinculado quando perfil === "responsavel" (RF04). */
  hortaId?: string;
  criadoEm: string;
}

export interface ConteudoEducativo {
  resumo: string;
  preparoSolo: string;
  dicasRega: string;
  consorcio: string[];
  pragasComuns: string;
  colheitaPontoIdeal: string;
  importanciaAmbiental: string;
}

export interface Especie {
  id: string;
  codigo: string;
  nomePopular: string;
  nomeNormalizado: string;
  nomeCientifico: string;
  tipo: TipoEspecie;
  cicloDias: number;
  necessidadeAgua: NecessidadeAgua;
  intervaloIrrigacaoDias: number;
  necessidadeLuz: NecessidadeLuz;
  imagemUrl: string;
  ativa: boolean;
  conteudoEducativo: ConteudoEducativo;
  criadoEm: string;
}

export interface Horta {
  id: string;
  codigo: string;
  nome: string;
  tipoUnidade: TipoUnidade;
  localizacao: string;
  areaM2: number;
  capacidadePlantas: number;
  /** ID do administrador proprietário (escopo de acesso). */
  adminId: string;
  /** Responsável principal exibido (RF02). */
  responsavelPrincipalId?: string;
  notificacaoEmailAtiva: boolean;
  ativa: boolean;
  criadoEm: string;
  /** Plantas ocupando a horta, vindo da API (`ocupacao`). */
  ocupacao?: number;
  /** Plantas livres, vindo da API (`capacidade_livre`). */
  capacidadeLivre?: number;
}

export interface Plantio {
  id: string;
  codigo: string;
  hortaId: string;
  especieId: string;
  canteiro: string;
  dataPlantio: string;
  dataColheitaPrevista: string;
  quantidade: number;
  situacao: SituacaoPlantio;
  observacoes?: string;
  loteOrigemId?: string;
  criadoPorId: string;
  criadoEm: string;
  atualizadoEm: string;
}

export interface Irrigacao {
  id: string;
  plantioId: string;
  hortaId: string;
  dataPrevista: string;
  status: "pendente" | "realizada";
  dataRealizada?: string;
  horaRealizada?: string;
  realizadaPorId?: string;
  realizadaPorNome?: string;
}

export interface Colheita {
  id: string;
  plantioId: string;
  hortaId: string;
  especieId: string;
  quantidade: number;
  unidade: UnidadeColheita;
  dataColheita: string;
  destino: DestinoColheita;
  observacoes?: string;
  registradaPorId: string;
  registradaPorNome: string;
  criadoEm: string;
}

export interface LoteMudas {
  id: string;
  codigo: string;
  viveiroId: string;
  especieId: string;
  quantidadeInicial: number;
  saldoAtual: number;
  dataProducao: string;
  observacoes?: string;
  criadoPorId: string;
  criadoEm: string;
}

export interface MovimentacaoMuda {
  id: string;
  loteId: string;
  viveiroId: string;
  tipo: TipoMovimentacaoMuda;
  quantidade: number;
  destinoDescricao: string;
  hortaDestinoId?: string;
  plantioDestinoId?: string;
  dataMovimentacao: string;
  responsavelId: string;
  responsavelNome: string;
  criadoEm: string;
}

export interface RegistroAuditoria {
  id: string;
  dataHora: string;
  usuarioId: string;
  usuarioNome: string;
  usuarioPerfil: PerfilUsuario;
  entidade: "plantio" | "irrigacao" | "colheita" | "especie" | "horta" | "usuario" | "viveiro" | "notificacao";
  entidadeId: string;
  hortaId?: string;
  acao: "criacao" | "edicao" | "irrigacao_registrada" | "inativacao" | "reativacao" | "baixa_mudas" | "envio_email" | "remocao";
  resumo: string;
}

export interface HistoricoTentativaEmail {
  tentativa: number;
  dataHora: string;
  sucesso: boolean;
  detalhe: string;
}

export interface LogEmailResumo {
  id: string;
  hortaId: string;
  hortaNome: string;
  destinatarios: string[];
  dataReferencia: string;
  status: "enviado" | "aguardando_reenvio" | "falha_definitiva";
  tentativas: number;
  maxTentativas: number;
  intervaloMinutos: number;
  proximaTentativaEm?: string;
  ultimoErro?: string;
  conteudoResumo: string;
  historico: HistoricoTentativaEmail[];
}

export interface AlertaOperacional {
  id: string;
  tipo: "irrigacao" | "colheita";
  hortaId: string;
  hortaNome: string;
  plantioId: string;
  especieNome: string;
  canteiro: string;
  dataPrevista: string;
  diasDiferenca: number;
  urgencia: "atrasado" | "hoje" | "proximo";
  textoUrgencia: string;
  irrigacaoId?: string;
}

export interface ConfiguracaoSistema {
  tempoRespostaMaxSegundos: number;
  alertaAntecedenciaDias: number;
  emailReenvioIntervaloMin: number;
  emailReenvioMaxTentativas: number;
}

export interface SemeiaDatabase {
  versao: number;
  configuracao: ConfiguracaoSistema;
  usuarios: Usuario[];
  especies: Especie[];
  hortas: Horta[];
  plantios: Plantio[];
  irrigacoes: Irrigacao[];
  colheitas: Colheita[];
  lotesMudas: LoteMudas[];
  movimentacoesMudas: MovimentacaoMuda[];
  auditoria: RegistroAuditoria[];
  logsEmail: LogEmailResumo[];
}
