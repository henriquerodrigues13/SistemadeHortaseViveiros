import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { hashPassword, verifyPassword } from "@/domain/crypto";
import {
  advanceEmailRetryAttempt,
  assertPlantingCapacity,
  assertUniqueEmail,
  assertUniqueSpeciesName,
  buildDailyEmailDigest,
  buildUrgentAlerts,
  calculateExpectedHarvestDate,
  canAccessFeature,
  canDeleteGarden,
  canDeleteSpecies,
  filterGardensByUser,
  generateIrrigationTasks,
  getWaterIntervalDays,
  isValidIsoDate,
  normalizeText,
  recalculatePlantingOnDateChange,
  resolvePlantingStatusAfterHarvest,
  toIsoDate,
  validateHarvestInput,
  validateNurseryBatchCreation,
  validateNurseryWithdrawal,
  validatePositiveNumber,
} from "@/domain/rules";
import { createInitialSeed } from "@/domain/seed";
import {
  type AlertaOperacional,
  type Colheita,
  type DestinoColheita,
  DomainError,
  type Especie,
  type Horta,
  type LogEmailResumo,
  type LoteMudas,
  type NecessidadeAgua,
  type NecessidadeLuz,
  type Plantio,
  type RegistroAuditoria,
  type SemeiaDatabase,
  type SituacaoPlantio,
  type TipoEspecie,
  type TipoMovimentacaoMuda,
  type TipoUnidade,
  type UnidadeColheita,
  type Usuario,
} from "@/domain/types";

const DB_KEY = "semeia_db_v2";
const SESSION_KEY = "semeia_session_user_id_v2";

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

interface SemeiaContextValue {
  db: SemeiaDatabase | null;
  loading: boolean;
  currentUser: Usuario | null;
  visibleHortas: Horta[];
  visiblePlantios: Plantio[];
  visibleIrrigacoes: SemeiaDatabase["irrigacoes"];
  visibleColheitas: Colheita[];
  visibleLotes: LoteMudas[];
  visibleMovimentacoes: SemeiaDatabase["movimentacoesMudas"];
  visibleAuditoria: RegistroAuditoria[];
  visibleLogsEmail: LogEmailResumo[];
  urgentAlerts: AlertaOperacional[];

  login: (email: string, senha: string) => Promise<Usuario>;
  quickDemoLogin: (email: string) => Promise<Usuario>;
  logout: () => void;
  registerAdmin: (input: {
    nome: string;
    email: string;
    telefone: string;
    senha: string;
  }) => Promise<Usuario>;
  registerResponsavel: (input: {
    nome: string;
    email: string;
    telefone: string;
    senha: string;
    hortaId: string;
  }) => Promise<Usuario>;

  createEspecie: (input: {
    nomePopular: string;
    nomeCientifico: string;
    tipo: TipoEspecie;
    cicloDias: number;
    necessidadeAgua: NecessidadeAgua;
    intervaloIrrigacaoDias?: number;
    necessidadeLuz: NecessidadeLuz;
    imagemUrl?: string;
    conteudoEducativo: Especie["conteudoEducativo"];
  }) => Especie;
  updateEspecie: (
    id: string,
    input: Partial<Omit<Especie, "id" | "codigo" | "nomeNormalizado" | "criadoEm">>,
  ) => Especie;
  toggleEspecieAtiva: (id: string) => Especie;
  deleteEspecie: (id: string) => void;

  createHorta: (input: {
    nome: string;
    tipoUnidade: TipoUnidade;
    localizacao: string;
    areaM2: number;
    capacidadePlantas: number;
    notificacaoEmailAtiva: boolean;
    responsavelPrincipalId?: string;
  }) => Horta;
  updateHorta: (
    id: string,
    input: Partial<Omit<Horta, "id" | "codigo" | "adminId" | "criadoEm">>,
  ) => Horta;
  toggleHortaAtiva: (id: string) => Horta;
  deleteHorta: (id: string) => void;

  createPlantio: (input: {
    hortaId: string;
    especieId: string;
    canteiro: string;
    dataPlantio: string;
    quantidade: number;
    observacoes?: string;
    loteOrigemId?: string;
  }) => Plantio;
  updatePlantioDate: (plantioId: string, novaDataPlantio: string) => Plantio;
  deletePlantio: (plantioId: string) => void;
  registerIrrigacao: (irrigacaoId: string) => void;
  undoIrrigacao: (irrigacaoId: string) => void;

  registerColheita: (input: {
    plantioId: string;
    quantidade: number;
    unidade: UnidadeColheita;
    dataColheita: string;
    destino: DestinoColheita;
    situacaoResultante: SituacaoPlantio;
    observacoes?: string;
  }) => Colheita;

  createLoteMudas: (input: {
    viveiroId: string;
    especieId: string;
    quantidadeInicial: number;
    dataProducao: string;
    observacoes?: string;
  }) => LoteMudas;
  registerMovimentacaoMuda: (input: {
    loteId: string;
    tipo: TipoMovimentacaoMuda;
    quantidade: number;
    destinoDescricao: string;
    hortaDestinoId?: string;
    dataMovimentacao: string;
  }) => void;

  dispatchDailySummaryEmail: (hortaId: string, simularFalhaSmtp?: boolean) => LogEmailResumo;
  retryEmailLog: (logId: string, simularSucesso: boolean) => LogEmailResumo;
  resetDemoData: () => Promise<void>;
}

const SemeiaContext = createContext<SemeiaContextValue | null>(null);

export function SemeiaProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<SemeiaDatabase | null>(null);
  const [sessionUserId, setSessionUserId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(SESSION_KEY);
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function hydrate() {
      try {
        const raw = localStorage.getItem(DB_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as SemeiaDatabase;
          if (parsed && parsed.versao === 1 && Array.isArray(parsed.usuarios)) {
            if (active) {
              setDb(parsed);
              setLoading(false);
            }
            return;
          }
        }
      } catch {
        // Fallback para seed inicial
      }
      const initial = await createInitialSeed();
      if (active) {
        setDb(initial);
        try {
          localStorage.setItem(DB_KEY, JSON.stringify(initial));
        } catch {
          // Ignora quota
        }
        setLoading(false);
      }
    }
    hydrate();
    return () => {
      active = false;
    };
  }, []);

  const persistDb = useCallback((updater: (prev: SemeiaDatabase) => SemeiaDatabase) => {
    setDb((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      try {
        localStorage.setItem(DB_KEY, JSON.stringify(next));
      } catch {
        // Ignora quota
      }
      return next;
    });
  }, []);

  const currentUser = useMemo(() => {
    if (!db || !sessionUserId) return null;
    return db.usuarios.find((u) => u.id === sessionUserId && u.ativo) ?? null;
  }, [db, sessionUserId]);

  const appendAudit = useCallback(
    (
      prev: SemeiaDatabase,
      actor: Usuario,
      entry: Omit<RegistroAuditoria, "id" | "dataHora" | "usuarioId" | "usuarioNome" | "usuarioPerfil">,
    ): RegistroAuditoria[] => {
      const novo: RegistroAuditoria = {
        id: uid("aud"),
        dataHora: new Date().toISOString(),
        usuarioId: actor.id,
        usuarioNome: actor.nome,
        usuarioPerfil: actor.perfil,
        ...entry,
      };
      return [novo, ...prev.auditoria].slice(0, 300);
    },
    [],
  );

  const visibleHortas = useMemo(() => {
    if (!db || !currentUser) return [];
    return filterGardensByUser(currentUser, db.hortas);
  }, [db, currentUser]);

  const visibleHortaIds = useMemo(() => new Set(visibleHortas.map((h) => h.id)), [visibleHortas]);

  const visiblePlantios = useMemo(() => {
    if (!db || !currentUser) return [];
    return db.plantios.filter((p) => visibleHortaIds.has(p.hortaId));
  }, [db, currentUser, visibleHortaIds]);

  const visibleIrrigacoes = useMemo(() => {
    if (!db || !currentUser) return [];
    return db.irrigacoes.filter((i) => visibleHortaIds.has(i.hortaId));
  }, [db, currentUser, visibleHortaIds]);

  const visibleColheitas = useMemo(() => {
    if (!db || !currentUser) return [];
    return db.colheitas.filter((c) => visibleHortaIds.has(c.hortaId));
  }, [db, currentUser, visibleHortaIds]);

  const visibleLotes = useMemo(() => {
    if (!db || !currentUser) return [];
    return db.lotesMudas.filter((l) => visibleHortaIds.has(l.viveiroId));
  }, [db, currentUser, visibleHortaIds]);

  const visibleMovimentacoes = useMemo(() => {
    if (!db || !currentUser) return [];
    return db.movimentacoesMudas.filter((m) => visibleHortaIds.has(m.viveiroId));
  }, [db, currentUser, visibleHortaIds]);

  const visibleAuditoria = useMemo(() => {
    if (!db || !currentUser) return [];
    if (currentUser.perfil === "hoot") return db.auditoria;
    return db.auditoria.filter((a) => !a.hortaId || visibleHortaIds.has(a.hortaId));
  }, [db, currentUser, visibleHortaIds]);

  const visibleLogsEmail = useMemo(() => {
    if (!db || !currentUser) return [];
    return db.logsEmail.filter((l) => visibleHortaIds.has(l.hortaId));
  }, [db, currentUser, visibleHortaIds]);

  const urgentAlerts = useMemo(() => {
    if (!db || !currentUser) return [];
    return buildUrgentAlerts({
      hortas: visibleHortas,
      plantios: visiblePlantios,
      irrigacoes: visibleIrrigacoes,
      especies: db.especies,
      antecedenciaDias: db.configuracao.alertaAntecedenciaDias,
    });
  }, [db, currentUser, visibleHortas, visiblePlantios, visibleIrrigacoes]);

  const login = useCallback(
    async (email: string, senha: string): Promise<Usuario> => {
      if (!db) throw new DomainError("Base ainda em carregamento.");
      const norm = email.trim().toLowerCase();
      const user = db.usuarios.find((u) => u.email.trim().toLowerCase() === norm && u.ativo);
      if (!user) {
        throw new DomainError("E-mail ou senha inválidos.", {
          codigo: "NAO_AUTENTICADO",
          campo: "email",
        });
      }
      const ok = await verifyPassword(senha, user.senhaHash);
      if (!ok) {
        throw new DomainError("E-mail ou senha inválidos.", {
          codigo: "NAO_AUTENTICADO",
          campo: "senha",
        });
      }
      setSessionUserId(user.id);
      try {
        localStorage.setItem(SESSION_KEY, user.id);
      } catch {
        // Ignora
      }
      return user;
    },
    [db],
  );

  const quickDemoLogin = useCallback(
    async (email: string): Promise<Usuario> => {
      if (!db) throw new DomainError("Base ainda em carregamento.");
      const norm = email.trim().toLowerCase();
      const user = db.usuarios.find((u) => u.email.trim().toLowerCase() === norm && u.ativo);
      if (!user) throw new DomainError("Conta de demonstração não encontrada.");
      setSessionUserId(user.id);
      try {
        localStorage.setItem(SESSION_KEY, user.id);
      } catch {
        // Ignora
      }
      return user;
    },
    [db],
  );

  const logout = useCallback(() => {
    setSessionUserId(null);
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      // Ignora
    }
  }, []);

  const registerAdmin = useCallback(
    async (input: { nome: string; email: string; telefone: string; senha: string }): Promise<Usuario> => {
      if (!db) throw new DomainError("Base ainda em carregamento.");
      if (!input.nome.trim()) {
        throw new DomainError("Informe o nome completo.", { codigo: "VALIDACAO", campo: "nome" });
      }
      assertUniqueEmail(input.email, db.usuarios);
      if (input.senha.length < 6) {
        throw new DomainError("A senha deve ter no mínimo 6 caracteres.", {
          codigo: "VALIDACAO",
          campo: "senha",
        });
      }
      const senhaHash = await hashPassword(input.senha);
      const novo: Usuario = {
        id: uid("usr-adm"),
        nome: input.nome.trim(),
        email: input.email.trim().toLowerCase(),
        telefone: input.telefone.trim(),
        perfil: "admin",
        senhaHash,
        ativo: true,
        criadoEm: new Date().toISOString(),
      };
      persistDb((prev) => ({
        ...prev,
        usuarios: [...prev.usuarios, novo],
        auditoria: appendAudit(prev, novo, {
          entidade: "usuario",
          entidadeId: novo.id,
          acao: "criacao",
          resumo: `Novo Administrador cadastrado: ${novo.nome}.`,
        }),
      }));
      setSessionUserId(novo.id);
      try {
        localStorage.setItem(SESSION_KEY, novo.id);
      } catch {
        // Ignora
      }
      return novo;
    },
    [db, persistDb, appendAudit],
  );

  const registerResponsavel = useCallback(
    async (input: {
      nome: string;
      email: string;
      telefone: string;
      senha: string;
      hortaId: string;
    }): Promise<Usuario> => {
      if (!db || !currentUser) throw new DomainError("Usuário não autenticado.", { codigo: "NAO_AUTENTICADO" });
      const perm = canAccessFeature(currentUser, "usuarios_gerenciar");
      if (!perm.allowed) throw new DomainError(perm.motivo ?? "Acesso negado.", { codigo: "ACESSO_NEGADO" });
      if (!input.nome.trim()) {
        throw new DomainError("Informe o nome do responsável.", { codigo: "VALIDACAO", campo: "nome" });
      }
      assertUniqueEmail(input.email, db.usuarios);
      if (input.senha.length < 6) {
        throw new DomainError("A senha deve ter no mínimo 6 caracteres.", {
          codigo: "VALIDACAO",
          campo: "senha",
        });
      }
      const horta = visibleHortas.find((h) => h.id === input.hortaId);
      if (!horta) {
        throw new DomainError("Selecione uma horta ou viveiro sob sua gestão.", {
          codigo: "VALIDACAO",
          campo: "hortaId",
        });
      }
      const senhaHash = await hashPassword(input.senha);
      const novo: Usuario = {
        id: uid("usr-rsp"),
        nome: input.nome.trim(),
        email: input.email.trim().toLowerCase(),
        telefone: input.telefone.trim(),
        perfil: "responsavel",
        senhaHash,
        ativo: true,
        criadoPorAdminId: currentUser.id,
        hortaId: horta.id,
        criadoEm: new Date().toISOString(),
      };
      persistDb((prev) => ({
        ...prev,
        usuarios: [...prev.usuarios, novo],
        hortas: prev.hortas.map((h) =>
          h.id === horta.id && !h.responsavelPrincipalId ? { ...h, responsavelPrincipalId: novo.id } : h,
        ),
        auditoria: appendAudit(prev, currentUser, {
          entidade: "usuario",
          entidadeId: novo.id,
          hortaId: horta.id,
          acao: "criacao",
          resumo: `Cadastrou responsável ${novo.nome} vinculado a ${horta.nome}.`,
        }),
      }));
      return novo;
    },
    [db, currentUser, visibleHortas, persistDb, appendAudit],
  );

  const createEspecie = useCallback(
    (input: {
      nomePopular: string;
      nomeCientifico: string;
      tipo: TipoEspecie;
      cicloDias: number;
      necessidadeAgua: NecessidadeAgua;
      intervaloIrrigacaoDias?: number;
      necessidadeLuz: NecessidadeLuz;
      imagemUrl?: string;
      conteudoEducativo: Especie["conteudoEducativo"];
    }): Especie => {
      if (!db || !currentUser) throw new DomainError("Não autenticado.", { codigo: "NAO_AUTENTICADO" });
      const perm = canAccessFeature(currentUser, "especies_gerenciar");
      if (!perm.allowed) throw new DomainError(perm.motivo ?? "Acesso negado.", { codigo: "ACESSO_NEGADO" });

      assertUniqueSpeciesName(input.nomePopular, db.especies);
      validatePositiveNumber(input.cicloDias, "cicloDias", "ciclo em dias");

      const nova: Especie = {
        id: uid("esp"),
        codigo: `ESP-${String(db.especies.length + 1).padStart(2, "0")}`,
        nomePopular: input.nomePopular.trim(),
        nomeNormalizado: normalizeText(input.nomePopular),
        nomeCientifico: input.nomeCientifico.trim(),
        tipo: input.tipo,
        cicloDias: Math.round(input.cicloDias),
        necessidadeAgua: input.necessidadeAgua,
        intervaloIrrigacaoDias: getWaterIntervalDays(input.necessidadeAgua, input.intervaloIrrigacaoDias),
        necessidadeLuz: input.necessidadeLuz,
        imagemUrl: input.imagemUrl?.trim() || "/images/horta-canteiros.jpg",
        ativa: true,
        conteudoEducativo: input.conteudoEducativo,
        criadoEm: new Date().toISOString(),
      };

      persistDb((prev) => ({
        ...prev,
        especies: [nova, ...prev.especies],
        auditoria: appendAudit(prev, currentUser, {
          entidade: "especie",
          entidadeId: nova.id,
          acao: "criacao",
          resumo: `Cadastrou espécie ${nova.nomePopular} (${nova.nomeCientifico}).`,
        }),
      }));
      return nova;
    },
    [db, currentUser, persistDb, appendAudit],
  );

  const updateEspecie = useCallback(
    (id: string, input: Partial<Omit<Especie, "id" | "codigo" | "nomeNormalizado" | "criadoEm">>): Especie => {
      if (!db || !currentUser) throw new DomainError("Não autenticado.", { codigo: "NAO_AUTENTICADO" });
      const perm = canAccessFeature(currentUser, "especies_gerenciar");
      if (!perm.allowed) throw new DomainError(perm.motivo ?? "Acesso negado.", { codigo: "ACESSO_NEGADO" });

      const atual = db.especies.find((e) => e.id === id);
      if (!atual) throw new DomainError("Espécie não encontrada.", { codigo: "NAO_ENCONTRADO" });

      if (input.nomePopular !== undefined) assertUniqueSpeciesName(input.nomePopular, db.especies, id);
      if (input.cicloDias !== undefined) validatePositiveNumber(input.cicloDias, "cicloDias", "ciclo em dias");

      const nextWater = input.necessidadeAgua ?? atual.necessidadeAgua;
      const atualizada: Especie = {
        ...atual,
        ...input,
        nomePopular: input.nomePopular?.trim() ?? atual.nomePopular,
        nomeNormalizado: normalizeText(input.nomePopular ?? atual.nomePopular),
        intervaloIrrigacaoDias: getWaterIntervalDays(
          nextWater,
          input.intervaloIrrigacaoDias ?? (input.necessidadeAgua ? undefined : atual.intervaloIrrigacaoDias),
        ),
      };

      persistDb((prev) => ({
        ...prev,
        especies: prev.especies.map((e) => (e.id === id ? atualizada : e)),
        auditoria: appendAudit(prev, currentUser, {
          entidade: "especie",
          entidadeId: id,
          acao: "edicao",
          resumo: `Atualizou ficha da espécie ${atualizada.nomePopular}.`,
        }),
      }));
      return atualizada;
    },
    [db, currentUser, persistDb, appendAudit],
  );

  const toggleEspecieAtiva = useCallback(
    (id: string): Especie => {
      if (!db || !currentUser) throw new DomainError("Não autenticado.", { codigo: "NAO_AUTENTICADO" });
      const perm = canAccessFeature(currentUser, "especies_gerenciar");
      if (!perm.allowed) throw new DomainError(perm.motivo ?? "Acesso negado.", { codigo: "ACESSO_NEGADO" });

      const atual = db.especies.find((e) => e.id === id);
      if (!atual) throw new DomainError("Espécie não encontrada.", { codigo: "NAO_ENCONTRADO" });

      const atualizada = { ...atual, ativa: !atual.ativa };
      persistDb((prev) => ({
        ...prev,
        especies: prev.especies.map((e) => (e.id === id ? atualizada : e)),
        auditoria: appendAudit(prev, currentUser, {
          entidade: "especie",
          entidadeId: id,
          acao: atualizada.ativa ? "reativacao" : "inativacao",
          resumo: `${atualizada.ativa ? "Reativou" : "Inativou"} a espécie ${atualizada.nomePopular}.`,
        }),
      }));
      return atualizada;
    },
    [db, currentUser, persistDb, appendAudit],
  );

  const deleteEspecie = useCallback(
    (id: string) => {
      if (!db || !currentUser) throw new DomainError("Não autenticado.", { codigo: "NAO_AUTENTICADO" });
      const perm = canAccessFeature(currentUser, "especies_gerenciar");
      if (!perm.allowed) throw new DomainError(perm.motivo ?? "Acesso negado.", { codigo: "ACESSO_NEGADO" });

      const check = canDeleteSpecies(id, db.plantios);
      if (!check.permitido) {
        throw new DomainError(check.motivo!, {
          codigo: "INTEGRIDADE_RNF04",
          detalhes: { sugerirInativacao: true, totalVinculados: check.totalVinculados },
        });
      }
      const alvo = db.especies.find((e) => e.id === id);
      persistDb((prev) => ({
        ...prev,
        especies: prev.especies.filter((e) => e.id !== id),
        auditoria: appendAudit(prev, currentUser, {
          entidade: "especie",
          entidadeId: id,
          acao: "remocao",
          resumo: `Excluiu espécie sem plantios vinculados: ${alvo?.nomePopular ?? id}.`,
        }),
      }));
    },
    [db, currentUser, persistDb, appendAudit],
  );

  const createHorta = useCallback(
    (input: {
      nome: string;
      tipoUnidade: TipoUnidade;
      localizacao: string;
      areaM2: number;
      capacidadePlantas: number;
      notificacaoEmailAtiva: boolean;
      responsavelPrincipalId?: string;
    }): Horta => {
      if (!db || !currentUser) throw new DomainError("Não autenticado.", { codigo: "NAO_AUTENTICADO" });
      const perm = canAccessFeature(currentUser, "hortas_gerenciar");
      if (!perm.allowed) throw new DomainError(perm.motivo ?? "Acesso negado.", { codigo: "ACESSO_NEGADO" });

      if (!input.nome.trim()) throw new DomainError("Informe o nome da unidade.", { campo: "nome" });
      validatePositiveNumber(input.areaM2, "areaM2", "área em m²");
      validatePositiveNumber(input.capacidadePlantas, "capacidadePlantas", "capacidade de plantas");

      const prefix = input.tipoUnidade === "viveiro" ? "VIV" : "HRT";
      const nova: Horta = {
        id: uid("hor"),
        codigo: `${prefix}-${String(db.hortas.length + 1).padStart(2, "0")}`,
        nome: input.nome.trim(),
        tipoUnidade: input.tipoUnidade,
        localizacao: input.localizacao.trim(),
        areaM2: Number(input.areaM2),
        capacidadePlantas: Math.round(input.capacidadePlantas),
        adminId: currentUser.id,
        responsavelPrincipalId: input.responsavelPrincipalId,
        notificacaoEmailAtiva: input.notificacaoEmailAtiva,
        ativa: true,
        criadoEm: new Date().toISOString(),
      };

      persistDb((prev) => ({
        ...prev,
        hortas: [nova, ...prev.hortas],
        auditoria: appendAudit(prev, currentUser, {
          entidade: "horta",
          entidadeId: nova.id,
          hortaId: nova.id,
          acao: "criacao",
          resumo: `Cadastrou ${nova.tipoUnidade === "viveiro" ? "viveiro" : "horta"} "${nova.nome}" (cap. ${nova.capacidadePlantas} plantas).`,
        }),
      }));
      return nova;
    },
    [db, currentUser, persistDb, appendAudit],
  );

  const updateHorta = useCallback(
    (id: string, input: Partial<Omit<Horta, "id" | "codigo" | "adminId" | "criadoEm">>): Horta => {
      if (!db || !currentUser) throw new DomainError("Não autenticado.", { codigo: "NAO_AUTENTICADO" });
      const perm = canAccessFeature(currentUser, "hortas_gerenciar");
      if (!perm.allowed) throw new DomainError(perm.motivo ?? "Acesso negado.", { codigo: "ACESSO_NEGADO" });

      const atual = visibleHortas.find((h) => h.id === id);
      if (!atual) throw new DomainError("Unidade não encontrada no seu escopo.", { codigo: "NAO_ENCONTRADO" });

      if (input.areaM2 !== undefined) validatePositiveNumber(input.areaM2, "areaM2", "área em m²");
      if (input.capacidadePlantas !== undefined) {
        validatePositiveNumber(input.capacidadePlantas, "capacidadePlantas", "capacidade de plantas");
      }

      const atualizada: Horta = { ...atual, ...input };
      persistDb((prev) => ({
        ...prev,
        hortas: prev.hortas.map((h) => (h.id === id ? atualizada : h)),
        auditoria: appendAudit(prev, currentUser, {
          entidade: "horta",
          entidadeId: id,
          hortaId: id,
          acao: "edicao",
          resumo: `Atualizou configurações de "${atualizada.nome}".`,
        }),
      }));
      return atualizada;
    },
    [db, currentUser, visibleHortas, persistDb, appendAudit],
  );

  const toggleHortaAtiva = useCallback(
    (id: string): Horta => {
      if (!db || !currentUser) throw new DomainError("Não autenticado.", { codigo: "NAO_AUTENTICADO" });
      const perm = canAccessFeature(currentUser, "hortas_gerenciar");
      if (!perm.allowed) throw new DomainError(perm.motivo ?? "Acesso negado.", { codigo: "ACESSO_NEGADO" });

      const atual = visibleHortas.find((h) => h.id === id);
      if (!atual) throw new DomainError("Unidade não encontrada.", { codigo: "NAO_ENCONTRADO" });

      const atualizada = { ...atual, ativa: !atual.ativa };
      persistDb((prev) => ({
        ...prev,
        hortas: prev.hortas.map((h) => (h.id === id ? atualizada : h)),
        auditoria: appendAudit(prev, currentUser, {
          entidade: "horta",
          entidadeId: id,
          hortaId: id,
          acao: atualizada.ativa ? "reativacao" : "inativacao",
          resumo: `${atualizada.ativa ? "Reativou" : "Inativou"} a unidade "${atualizada.nome}".`,
        }),
      }));
      return atualizada;
    },
    [db, currentUser, visibleHortas, persistDb, appendAudit],
  );

  const deleteHorta = useCallback(
    (id: string) => {
      if (!db || !currentUser) throw new DomainError("Não autenticado.", { codigo: "NAO_AUTENTICADO" });
      const perm = canAccessFeature(currentUser, "hortas_gerenciar");
      if (!perm.allowed) throw new DomainError(perm.motivo ?? "Acesso negado.", { codigo: "ACESSO_NEGADO" });

      const check = canDeleteGarden(id, db.plantios);
      if (!check.permitido) {
        throw new DomainError(check.motivo!, {
          codigo: "INTEGRIDADE_RNF04",
          detalhes: { sugerirInativacao: true, totalVinculados: check.totalVinculados },
        });
      }
      const alvo = visibleHortas.find((h) => h.id === id);
      persistDb((prev) => ({
        ...prev,
        hortas: prev.hortas.filter((h) => h.id !== id),
        auditoria: appendAudit(prev, currentUser, {
          entidade: "horta",
          entidadeId: id,
          acao: "remocao",
          resumo: `Excluiu unidade sem plantios vinculados: ${alvo?.nome ?? id}.`,
        }),
      }));
    },
    [db, currentUser, visibleHortas, persistDb, appendAudit],
  );

  const createPlantio = useCallback(
    (input: {
      hortaId: string;
      especieId: string;
      canteiro: string;
      dataPlantio: string;
      quantidade: number;
      observacoes?: string;
      loteOrigemId?: string;
    }): Plantio => {
      if (!db || !currentUser) throw new DomainError("Não autenticado.", { codigo: "NAO_AUTENTICADO" });
      const horta = visibleHortas.find((h) => h.id === input.hortaId);
      if (!horta) throw new DomainError("Selecione uma horta ou viveiro válido.", { campo: "hortaId" });
      const especie = db.especies.find((e) => e.id === input.especieId && e.ativa);
      if (!especie) throw new DomainError("Selecione uma espécie ativa.", { campo: "especieId" });
      if (!isValidIsoDate(input.dataPlantio)) {
        throw new DomainError("A data do plantio informada é inválida.", {
          codigo: "VALIDACAO",
          campo: "dataPlantio",
        });
      }

      assertPlantingCapacity(horta, db.plantios, input.quantidade);

      let loteSelecionado: LoteMudas | undefined;
      if (input.loteOrigemId) {
        loteSelecionado = db.lotesMudas.find((l) => l.id === input.loteOrigemId);
        if (!loteSelecionado) {
          throw new DomainError("Lote de mudas não encontrado.", { campo: "loteOrigemId" });
        }
        validateNurseryWithdrawal(loteSelecionado, input.quantidade);
      }

      const dataColheitaPrevista = calculateExpectedHarvestDate(input.dataPlantio, especie.cicloDias);
      const nowIso = new Date().toISOString();
      const novoPlantio: Plantio = {
        id: uid("plt"),
        codigo: `PLT-${101 + db.plantios.length}`,
        hortaId: horta.id,
        especieId: especie.id,
        canteiro: input.canteiro.trim() || "Canteiro Principal",
        dataPlantio: input.dataPlantio,
        dataColheitaPrevista,
        quantidade: Math.round(input.quantidade),
        situacao: "em_andamento",
        observacoes: input.observacoes?.trim(),
        loteOrigemId: loteSelecionado?.id,
        criadoPorId: currentUser.id,
        criadoEm: nowIso,
        atualizadoEm: nowIso,
      };

      const novasIrrigacoes = generateIrrigationTasks(novoPlantio, especie);

      persistDb((prev) => {
        let lotesAtualizados = prev.lotesMudas;
        let movsAtualizadas = prev.movimentacoesMudas;
        if (loteSelecionado) {
          lotesAtualizados = prev.lotesMudas.map((l) =>
            l.id === loteSelecionado.id ? { ...l, saldoAtual: l.saldoAtual - novoPlantio.quantidade } : l,
          );
          movsAtualizadas = [
            {
              id: uid("mov"),
              loteId: loteSelecionado.id,
              viveiroId: loteSelecionado.viveiroId,
              tipo: "plantio",
              quantidade: novoPlantio.quantidade,
              destinoDescricao: `Plantio ${novoPlantio.codigo} · ${horta.nome}`,
              hortaDestinoId: horta.id,
              plantioDestinoId: novoPlantio.id,
              dataMovimentacao: novoPlantio.dataPlantio,
              responsavelId: currentUser.id,
              responsavelNome: currentUser.nome,
              criadoEm: nowIso,
            },
            ...prev.movimentacoesMudas,
          ];
        }

        return {
          ...prev,
          plantios: [novoPlantio, ...prev.plantios],
          irrigacoes: [...prev.irrigacoes, ...novasIrrigacoes],
          lotesMudas: lotesAtualizados,
          movimentacoesMudas: movsAtualizadas,
          auditoria: appendAudit(prev, currentUser, {
            entidade: "plantio",
            entidadeId: novoPlantio.id,
            hortaId: horta.id,
            acao: "criacao",
            resumo: `Registrou plantio ${novoPlantio.codigo}: ${novoPlantio.quantidade} mudas de ${especie.nomePopular} em ${horta.nome} (${novasIrrigacoes.length} regas geradas).`,
          }),
        };
      });

      return novoPlantio;
    },
    [db, currentUser, visibleHortas, persistDb, appendAudit],
  );

  const updatePlantioDate = useCallback(
    (plantioId: string, novaDataPlantio: string): Plantio => {
      if (!db || !currentUser) throw new DomainError("Não autenticado.", { codigo: "NAO_AUTENTICADO" });
      const plantio = visiblePlantios.find((p) => p.id === plantioId);
      if (!plantio) throw new DomainError("Plantio não encontrado.", { codigo: "NAO_ENCONTRADO" });
      const especie = db.especies.find((e) => e.id === plantio.especieId);
      if (!especie) throw new DomainError("Espécie vinculada não encontrada.");

      const { plantioAtualizado, irrigacoesAtualizadas } = recalculatePlantingOnDateChange(
        plantio,
        novaDataPlantio,
        especie,
        db.irrigacoes,
      );

      persistDb((prev) => ({
        ...prev,
        plantios: prev.plantios.map((p) => (p.id === plantioId ? plantioAtualizado : p)),
        irrigacoes: irrigacoesAtualizadas,
        auditoria: appendAudit(prev, currentUser, {
          entidade: "plantio",
          entidadeId: plantioId,
          hortaId: plantio.hortaId,
          acao: "edicao",
          resumo: `Alterou data do plantio ${plantio.codigo} (${especie.nomePopular}) para ${novaDataPlantio}; colheita recalculada para ${plantioAtualizado.dataColheitaPrevista}.`,
        }),
      }));

      return plantioAtualizado;
    },
    [db, currentUser, visiblePlantios, persistDb, appendAudit],
  );

  const deletePlantio = useCallback(
    (plantioId: string) => {
      if (!db || !currentUser) throw new DomainError("Não autenticado.", { codigo: "NAO_AUTENTICADO" });
      const plantio = visiblePlantios.find((p) => p.id === plantioId);
      if (!plantio) throw new DomainError("Plantio não encontrado.");
      const especie = db.especies.find((e) => e.id === plantio.especieId);

      persistDb((prev) => ({
        ...prev,
        plantios: prev.plantios.filter((p) => p.id !== plantioId),
        irrigacoes: prev.irrigacoes.filter((i) => i.plantioId !== plantioId),
        auditoria: appendAudit(prev, currentUser, {
          entidade: "plantio",
          entidadeId: plantioId,
          hortaId: plantio.hortaId,
          acao: "remocao",
          resumo: `Removeu plantio ${plantio.codigo} (${especie?.nomePopular ?? ""}).`,
        }),
      }));
    },
    [db, currentUser, visiblePlantios, persistDb, appendAudit],
  );

  const registerIrrigacao = useCallback(
    (irrigacaoId: string) => {
      if (!db || !currentUser) throw new DomainError("Não autenticado.", { codigo: "NAO_AUTENTICADO" });
      const irr = visibleIrrigacoes.find((i) => i.id === irrigacaoId);
      if (!irr) throw new DomainError("Tarefa de irrigação não encontrada.");
      const plantio = db.plantios.find((p) => p.id === irr.plantioId);
      const especie = plantio ? db.especies.find((e) => e.id === plantio.especieId) : undefined;
      const now = new Date();
      const dataRealizada = toIsoDate(now);
      const horaRealizada = now.toTimeString().slice(0, 5);

      persistDb((prev) => ({
        ...prev,
        irrigacoes: prev.irrigacoes.map((i) =>
          i.id === irrigacaoId
            ? {
                ...i,
                status: "realizada",
                dataRealizada,
                horaRealizada,
                realizadaPorId: currentUser.id,
                realizadaPorNome: currentUser.nome,
              }
            : i,
        ),
        auditoria: appendAudit(prev, currentUser, {
          entidade: "irrigacao",
          entidadeId: irrigacaoId,
          hortaId: irr.hortaId,
          acao: "irrigacao_registrada",
          resumo: `Registrou irrigação de ${especie?.nomePopular ?? "plantio"} (${plantio?.canteiro ?? ""}) prevista para ${irr.dataPrevista}.`,
        }),
      }));
    },
    [db, currentUser, visibleIrrigacoes, persistDb, appendAudit],
  );

  const undoIrrigacao = useCallback(
    (irrigacaoId: string) => {
      if (!db || !currentUser) throw new DomainError("Não autenticado.");
      const irr = visibleIrrigacoes.find((i) => i.id === irrigacaoId);
      if (!irr) return;

      persistDb((prev) => ({
        ...prev,
        irrigacoes: prev.irrigacoes.map((i) =>
          i.id === irrigacaoId
            ? {
                ...i,
                status: "pendente",
                dataRealizada: undefined,
                horaRealizada: undefined,
                realizadaPorId: undefined,
                realizadaPorNome: undefined,
              }
            : i,
        ),
        auditoria: appendAudit(prev, currentUser, {
          entidade: "irrigacao",
          entidadeId: irrigacaoId,
          hortaId: irr.hortaId,
          acao: "edicao",
          resumo: `Reabriu tarefa de irrigação (${irr.dataPrevista}) como pendente.`,
        }),
      }));
    },
    [db, currentUser, visibleIrrigacoes, persistDb, appendAudit],
  );

  const registerColheita = useCallback(
    (input: {
      plantioId: string;
      quantidade: number;
      unidade: UnidadeColheita;
      dataColheita: string;
      destino: DestinoColheita;
      situacaoResultante: SituacaoPlantio;
      observacoes?: string;
    }): Colheita => {
      if (!db || !currentUser) throw new DomainError("Não autenticado.", { codigo: "NAO_AUTENTICADO" });
      const plantio = visiblePlantios.find((p) => p.id === input.plantioId);
      if (!plantio) throw new DomainError("Selecione um plantio válido.", { campo: "plantioId" });

      validateHarvestInput(plantio, input.quantidade, input.dataColheita);
      const novaSituacao = resolvePlantingStatusAfterHarvest(input.situacaoResultante);
      const especie = db.especies.find((e) => e.id === plantio.especieId);

      const novaColheita: Colheita = {
        id: uid("col"),
        plantioId: plantio.id,
        hortaId: plantio.hortaId,
        especieId: plantio.especieId,
        quantidade: Number(input.quantidade),
        unidade: input.unidade,
        dataColheita: input.dataColheita,
        destino: input.destino,
        observacoes: input.observacoes?.trim(),
        registradaPorId: currentUser.id,
        registradaPorNome: currentUser.nome,
        criadoEm: new Date().toISOString(),
      };

      persistDb((prev) => ({
        ...prev,
        colheitas: [novaColheita, ...prev.colheitas],
        plantios: prev.plantios.map((p) =>
          p.id === plantio.id
            ? { ...p, situacao: novaSituacao, atualizadoEm: new Date().toISOString() }
            : p,
        ),
        auditoria: appendAudit(prev, currentUser, {
          entidade: "colheita",
          entidadeId: novaColheita.id,
          hortaId: plantio.hortaId,
          acao: "criacao",
          resumo: `Registrou colheita de ${novaColheita.quantidade} ${novaColheita.unidade} de ${especie?.nomePopular ?? ""} (${plantio.codigo}) — situação: ${novaSituacao}.`,
        }),
      }));

      return novaColheita;
    },
    [db, currentUser, visiblePlantios, persistDb, appendAudit],
  );

  const createLoteMudas = useCallback(
    (input: {
      viveiroId: string;
      especieId: string;
      quantidadeInicial: number;
      dataProducao: string;
      observacoes?: string;
    }): LoteMudas => {
      if (!db || !currentUser) throw new DomainError("Não autenticado.", { codigo: "NAO_AUTENTICADO" });
      const unidade = visibleHortas.find((h) => h.id === input.viveiroId);
      if (!unidade) throw new DomainError("Selecione um viveiro válido.", { campo: "viveiroId" });

      validateNurseryBatchCreation(unidade);
      validatePositiveNumber(input.quantidadeInicial, "quantidadeInicial", "quantidade de mudas");
      if (!isValidIsoDate(input.dataProducao)) {
        throw new DomainError("Data de produção inválida.", { campo: "dataProducao" });
      }
      const especie = db.especies.find((e) => e.id === input.especieId && e.ativa);
      if (!especie) throw new DomainError("Selecione uma espécie ativa.", { campo: "especieId" });

      const qtd = Math.round(input.quantidadeInicial);
      const novoLote: LoteMudas = {
        id: uid("lot"),
        codigo: `LOT-2026-${String(db.lotesMudas.length + 1).padStart(2, "0")}`,
        viveiroId: unidade.id,
        especieId: especie.id,
        quantidadeInicial: qtd,
        saldoAtual: qtd,
        dataProducao: input.dataProducao,
        observacoes: input.observacoes?.trim(),
        criadoPorId: currentUser.id,
        criadoEm: new Date().toISOString(),
      };

      persistDb((prev) => ({
        ...prev,
        lotesMudas: [novoLote, ...prev.lotesMudas],
        auditoria: appendAudit(prev, currentUser, {
          entidade: "viveiro",
          entidadeId: novoLote.id,
          hortaId: unidade.id,
          acao: "criacao",
          resumo: `Cadastrou lote ${novoLote.codigo} com ${qtd} mudas de ${especie.nomePopular} em ${unidade.nome}.`,
        }),
      }));

      return novoLote;
    },
    [db, currentUser, visibleHortas, persistDb, appendAudit],
  );

  const registerMovimentacaoMuda = useCallback(
    (input: {
      loteId: string;
      tipo: TipoMovimentacaoMuda;
      quantidade: number;
      destinoDescricao: string;
      hortaDestinoId?: string;
      dataMovimentacao: string;
    }) => {
      if (!db || !currentUser) throw new DomainError("Não autenticado.", { codigo: "NAO_AUTENTICADO" });
      const lote = visibleLotes.find((l) => l.id === input.loteId);
      if (!lote) throw new DomainError("Lote não encontrado.", { campo: "loteId" });
      if (!isValidIsoDate(input.dataMovimentacao)) {
        throw new DomainError("Data da movimentação inválida.", { campo: "dataMovimentacao" });
      }

      const novoSaldo = validateNurseryWithdrawal(lote, input.quantidade);
      const especie = db.especies.find((e) => e.id === lote.especieId);
      const nowIso = new Date().toISOString();

      const mov = {
        id: uid("mov"),
        loteId: lote.id,
        viveiroId: lote.viveiroId,
        tipo: input.tipo,
        quantidade: Math.round(input.quantidade),
        destinoDescricao:
          input.destinoDescricao.trim() ||
          (input.tipo === "doacao" ? "Doação comunitária" : "Plantio comunitário"),
        hortaDestinoId: input.hortaDestinoId,
        dataMovimentacao: input.dataMovimentacao,
        responsavelId: currentUser.id,
        responsavelNome: currentUser.nome,
        criadoEm: nowIso,
      };

      persistDb((prev) => ({
        ...prev,
        lotesMudas: prev.lotesMudas.map((l) => (l.id === lote.id ? { ...l, saldoAtual: novoSaldo } : l)),
        movimentacoesMudas: [mov, ...prev.movimentacoesMudas],
        auditoria: appendAudit(prev, currentUser, {
          entidade: "viveiro",
          entidadeId: lote.id,
          hortaId: lote.viveiroId,
          acao: "baixa_mudas",
          resumo: `Baixou ${mov.quantidade} mudas de ${especie?.nomePopular ?? ""} (${lote.codigo}) para ${mov.tipo === "doacao" ? "doação" : "plantio"} (saldo: ${novoSaldo}).`,
        }),
      }));
    },
    [db, currentUser, visibleLotes, persistDb, appendAudit],
  );

  const dispatchDailySummaryEmail = useCallback(
    (hortaId: string, simularFalhaSmtp = false): LogEmailResumo => {
      if (!db || !currentUser) throw new DomainError("Não autenticado.");
      const horta = visibleHortas.find((h) => h.id === hortaId);
      if (!horta) throw new DomainError("Horta não encontrada.");
      if (!horta.notificacaoEmailAtiva) {
        throw new DomainError(
          `A notificação diária por e-mail está desativada para "${horta.nome}". Ative-a primeiro (RF21).`,
        );
      }

      const destinatarios = db.usuarios
        .filter((u) => u.perfil === "responsavel" && u.hortaId === horta.id && u.ativo)
        .map((u) => u.email);
      const alertasHorta = urgentAlerts.filter((a) => a.hortaId === horta.id);
      const todayIso = toIsoDate();
      const conteudo = buildDailyEmailDigest(horta, destinatarios, alertasHorta, todayIso);
      const agora = new Date();

      const baseLog: LogEmailResumo = {
        id: uid("eml"),
        hortaId: horta.id,
        hortaNome: horta.nome,
        destinatarios: destinatarios.length ? destinatarios : [currentUser.email],
        dataReferencia: todayIso,
        status: "aguardando_reenvio",
        tentativas: 0,
        maxTentativas: db.configuracao.emailReenvioMaxTentativas,
        intervaloMinutos: db.configuracao.emailReenvioIntervaloMin,
        conteudoResumo: conteudo,
        historico: [],
      };

      const processado = advanceEmailRetryAttempt(baseLog, !simularFalhaSmtp, agora);

      persistDb((prev) => ({
        ...prev,
        logsEmail: [processado, ...prev.logsEmail],
        auditoria: appendAudit(prev, currentUser, {
          entidade: "notificacao",
          entidadeId: processado.id,
          hortaId: horta.id,
          acao: "envio_email",
          resumo:
            processado.status === "enviado"
              ? `Enviou resumo diário por e-mail de "${horta.nome}" (${alertasHorta.length} alertas).`
              : `Falha no envio do resumo diário de "${horta.nome}" — retentativa 1/3 agendada em 15 min (RNF09).`,
        }),
      }));

      return processado;
    },
    [db, currentUser, visibleHortas, urgentAlerts, persistDb, appendAudit],
  );

  const retryEmailLog = useCallback(
    (logId: string, simularSucesso: boolean): LogEmailResumo => {
      if (!db || !currentUser) throw new DomainError("Não autenticado.");
      const alvo = visibleLogsEmail.find((l) => l.id === logId);
      if (!alvo) throw new DomainError("Registro de e-mail não encontrado.");

      const baseTime = alvo.proximaTentativaEm ? new Date(alvo.proximaTentativaEm) : new Date();
      const atualizado = advanceEmailRetryAttempt(alvo, simularSucesso, baseTime);

      persistDb((prev) => ({
        ...prev,
        logsEmail: prev.logsEmail.map((l) => (l.id === logId ? atualizado : l)),
        auditoria: appendAudit(prev, currentUser, {
          entidade: "notificacao",
          entidadeId: logId,
          hortaId: alvo.hortaId,
          acao: "envio_email",
          resumo:
            atualizado.status === "enviado"
              ? `Reenvio #${atualizado.tentativas} do resumo de "${alvo.hortaNome}" entregue com sucesso.`
              : `Tentativa #${atualizado.tentativas}/${atualizado.maxTentativas} falhou para "${alvo.hortaNome}" (${atualizado.status}).`,
        }),
      }));

      return atualizado;
    },
    [db, currentUser, visibleLogsEmail, persistDb, appendAudit],
  );

  const resetDemoData = useCallback(async () => {
    const fresh = await createInitialSeed();
    setDb(fresh);
    try {
      localStorage.setItem(DB_KEY, JSON.stringify(fresh));
    } catch {
      // Ignora
    }
  }, []);

  const value: SemeiaContextValue = {
    db,
    loading,
    currentUser,
    visibleHortas,
    visiblePlantios,
    visibleIrrigacoes,
    visibleColheitas,
    visibleLotes,
    visibleMovimentacoes,
    visibleAuditoria,
    visibleLogsEmail,
    urgentAlerts,
    login,
    quickDemoLogin,
    logout,
    registerAdmin,
    registerResponsavel,
    createEspecie,
    updateEspecie,
    toggleEspecieAtiva,
    deleteEspecie,
    createHorta,
    updateHorta,
    toggleHortaAtiva,
    deleteHorta,
    createPlantio,
    updatePlantioDate,
    deletePlantio,
    registerIrrigacao,
    undoIrrigacao,
    registerColheita,
    createLoteMudas,
    registerMovimentacaoMuda,
    dispatchDailySummaryEmail,
    retryEmailLog,
    resetDemoData,
  };

  return <SemeiaContext.Provider value={value}>{children}</SemeiaContext.Provider>;
}

export function useSemeia(): SemeiaContextValue {
  const ctx = useContext(SemeiaContext);
  if (!ctx) throw new Error("useSemeia deve ser usado dentro de SemeiaProvider");
  return ctx;
}
