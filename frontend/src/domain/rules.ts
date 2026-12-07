import {
  type AlertaOperacional,
  type Colheita,
  DomainError,
  type Especie,
  type FeatureKey,
  type Horta,
  type Irrigacao,
  type LogEmailResumo,
  type LoteMudas,
  type NecessidadeAgua,
  type Plantio,
  type SituacaoPlantio,
  type StatusIrrigacao,
  type Usuario,
} from "./types";

/** Remove acentos, converte para minúsculas e reduz espaços (RF07, RF08). */
export function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

/** Retorna data local no formato YYYY-MM-DD. */
export function toIsoDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Soma dias a uma data YYYY-MM-DD sem drift de fuso horário. */
export function addDaysIso(isoDate: string, days: number): string {
  if (!isValidIsoDate(isoDate)) {
    throw new DomainError("Data inválida para cálculo.", {
      codigo: "VALIDACAO",
      campo: "data",
    });
  }
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

/** Diferença em dias inteiros: targetIso - baseIso. */
export function diffDaysIso(targetIso: string, baseIso: string): number {
  const [ty, tm, td] = targetIso.split("-").map(Number);
  const [by, bm, bd] = baseIso.split("-").map(Number);
  const tMs = Date.UTC(ty, tm - 1, td);
  const bMs = Date.UTC(by, bm - 1, bd);
  return Math.round((tMs - bMs) / 86_400_000);
}

/** RNF08: Valida datas YYYY-MM-DD reais (rejeita 2026-02-31, 2026-13-01 etc.). */
export function isValidIsoDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split("-").map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function formatDateBr(isoDate: string): string {
  if (!isValidIsoDate(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split("-");
  return `${d}/${m}/${y}`;
}

export function formatDateTimeBr(isoDateTime: string): string {
  const dt = new Date(isoDateTime);
  if (Number.isNaN(dt.getTime())) return isoDateTime;
  return dt.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** RNF08: Valida quantidades estritamente positivas (> 0). */
export function validatePositiveNumber(
  value: number,
  campo: string,
  label = "quantidade",
): number {
  if (typeof value !== "number" || Number.isNaN(value) || !Number.isFinite(value) || value <= 0) {
    throw new DomainError(`Informe um valor maior que zero para ${label}.`, {
      codigo: "REGRA_DE_NEGOCIO",
      campo,
    });
  }
  return value;
}

/** RF09: Calcula data prevista de colheita com base no ciclo em dias da espécie. */
export function calculateExpectedHarvestDate(dataPlantio: string, cicloDias: number): string {
  if (!isValidIsoDate(dataPlantio)) {
    throw new DomainError("A data do plantio informada é inválida.", {
      codigo: "VALIDACAO",
      campo: "dataPlantio",
    });
  }
  validatePositiveNumber(cicloDias, "cicloDias", "ciclo em dias");
  return addDaysIso(dataPlantio, Math.round(cicloDias));
}

/** RF10: Converte necessidade de água no intervalo padrão de dias entre regas. */
export function getWaterIntervalDays(
  necessidadeAgua: NecessidadeAgua,
  customInterval?: number,
): number {
  if (customInterval && customInterval > 0) return Math.round(customInterval);
  switch (necessidadeAgua) {
    case "alta":
      return 1;
    case "media":
      return 2;
    case "baixa":
      return 4;
  }
}

/** RF10: Gera cronograma completo de irrigação do plantio até a colheita prevista. */
export function generateIrrigationTasks(
  plantio: Pick<Plantio, "id" | "hortaId" | "dataPlantio" | "dataColheitaPrevista">,
  especie: Pick<Especie, "necessidadeAgua" | "intervaloIrrigacaoDias">,
): Irrigacao[] {
  const interval = getWaterIntervalDays(especie.necessidadeAgua, especie.intervaloIrrigacaoDias);
  const tasks: Irrigacao[] = [];
  let current = plantio.dataPlantio;
  let index = 1;

  while (current <= plantio.dataColheitaPrevista) {
    tasks.push({
      id: `irr-${plantio.id}-${index}`,
      plantioId: plantio.id,
      hortaId: plantio.hortaId,
      dataPrevista: current,
      status: "pendente",
    });
    current = addDaysIso(current, interval);
    index += 1;
    if (index > 400) break;
  }

  return tasks;
}

/** RF15: Recalcula data prevista de colheita e cronograma mantendo irrigações já realizadas. */
export function recalculatePlantingOnDateChange(
  plantio: Plantio,
  novaDataPlantio: string,
  especie: Especie,
  irrigacoesExistentes: Irrigacao[],
): { plantioAtualizado: Plantio; irrigacoesAtualizadas: Irrigacao[] } {
  if (!isValidIsoDate(novaDataPlantio)) {
    throw new DomainError("A nova data do plantio informada não existe no calendário.", {
      codigo: "VALIDACAO",
      campo: "dataPlantio",
    });
  }

  const novaColheitaPrevista = calculateExpectedHarvestDate(novaDataPlantio, especie.cicloDias);
  const realizadas = irrigacoesExistentes.filter(
    (i) => i.plantioId === plantio.id && i.status === "realizada",
  );
  const realizadasDatas = new Set(realizadas.map((r) => r.dataPrevista));

  const geradas = generateIrrigationTasks(
    {
      id: plantio.id,
      hortaId: plantio.hortaId,
      dataPlantio: novaDataPlantio,
      dataColheitaPrevista: novaColheitaPrevista,
    },
    especie,
  ).filter((g) => !realizadasDatas.has(g.dataPrevista));

  const outras = irrigacoesExistentes.filter((i) => i.plantioId !== plantio.id);

  return {
    plantioAtualizado: {
      ...plantio,
      dataPlantio: novaDataPlantio,
      dataColheitaPrevista: novaColheitaPrevista,
      atualizadoEm: new Date().toISOString(),
    },
    irrigacoesAtualizadas: [...outras, ...realizadas, ...geradas],
  };
}

/** RF13: Calcula plantas ativas e saldo livre da horta (plantios não totalmente colhidos). */
export function getGardenCapacityUsage(
  horta: Pick<Horta, "id" | "capacidadePlantas">,
  plantios: Plantio[],
  ignorePlantioId?: string,
): { ocupadas: number; livre: number; percentual: number } {
  const ocupadas = plantios
    .filter(
      (p) =>
        p.hortaId === horta.id &&
        p.id !== ignorePlantioId &&
        p.situacao !== "colhido",
    )
    .reduce((acc, p) => acc + p.quantidade, 0);

  const livre = Math.max(0, horta.capacidadePlantas - ocupadas);
  const percentual =
    horta.capacidadePlantas > 0
      ? Math.min(100, Math.round((ocupadas / horta.capacidadePlantas) * 100))
      : 0;

  return { ocupadas, livre, percentual };
}

/** RF13: Bloqueia plantio que exceda capacidade livre da horta e informa saldo disponível. */
export function assertPlantingCapacity(
  horta: Horta,
  plantios: Plantio[],
  quantidade: number,
  ignorePlantioId?: string,
): void {
  validatePositiveNumber(quantidade, "quantidade", "quantidade de plantas");
  const { livre } = getGardenCapacityUsage(horta, plantios, ignorePlantioId);
  if (quantidade > livre) {
    throw new DomainError(
      `Capacidade insuficiente em "${horta.nome}". Capacidade livre atual: ${livre} plantas (solicitado: ${quantidade}).`,
      {
        codigo: "REGRA_DE_NEGOCIO",
        campo: "quantidade",
        detalhes: { capacidadeLivre: livre, solicitado: quantidade },
      },
    );
  }
}

/** RF07: Garante unicidade de nome popular normalizado no catálogo global. */
export function assertUniqueSpeciesName(
  nomePopular: string,
  especies: Especie[],
  ignoreId?: string,
): void {
  const norm = normalizeText(nomePopular);
  if (!norm) {
    throw new DomainError("Informe o nome popular da espécie.", {
      codigo: "VALIDACAO",
      campo: "nomePopular",
    });
  }
  const duplicada = especies.find((e) => e.id !== ignoreId && e.nomeNormalizado === norm);
  if (duplicada) {
    throw new DomainError(
      `Já existe uma espécie cadastrada com o nome popular "${duplicada.nomePopular}".`,
      {
        codigo: "CONFLITO",
        campo: "nomePopular",
      },
    );
  }
}

/** RF08: Busca instantânea de espécies por nome popular/científico ignorando acentos e caixa. */
export function searchSpecies(especies: Especie[], termo: string): Especie[] {
  const q = normalizeText(termo);
  if (!q) return especies;
  return especies.filter(
    (e) =>
      e.nomeNormalizado.includes(q) ||
      normalizeText(e.nomeCientifico).includes(q) ||
      normalizeText(e.codigo).includes(q),
  );
}

/** RF03: Valida unicidade de e-mail no cadastro de usuários. */
export function assertUniqueEmail(email: string, usuarios: Usuario[], ignoreUserId?: string): void {
  const norm = email.trim().toLowerCase();
  if (!norm || !norm.includes("@")) {
    throw new DomainError("Informe um e-mail válido.", {
      codigo: "VALIDACAO",
      campo: "email",
    });
  }
  const existe = usuarios.find(
    (u) => u.id !== ignoreUserId && u.email.trim().toLowerCase() === norm,
  );
  if (existe) {
    throw new DomainError(`O e-mail "${email}" já está em uso por outro usuário.`, {
      codigo: "CONFLITO",
      campo: "email",
    });
  }
}

/** RNF04: Impede excluir espécie ou horta com plantio vinculado e sugere inativação. */
export function canDeleteSpecies(
  especieId: string,
  plantios: Plantio[],
): { permitido: boolean; motivo?: string; totalVinculados: number } {
  const vinculados = plantios.filter((p) => p.especieId === especieId).length;
  if (vinculados > 0) {
    return {
      permitido: false,
      totalVinculados: vinculados,
      motivo: `Esta espécie possui ${vinculados} plantio(s) vinculado(s) e não pode ser excluída. Recomendamos inativá-la para preservar o histórico.`,
    };
  }
  return { permitido: true, totalVinculados: 0 };
}

export function canDeleteGarden(
  hortaId: string,
  plantios: Plantio[],
): { permitido: boolean; motivo?: string; totalVinculados: number } {
  const vinculados = plantios.filter((p) => p.hortaId === hortaId).length;
  if (vinculados > 0) {
    return {
      permitido: false,
      totalVinculados: vinculados,
      motivo: `Esta unidade possui ${vinculados} plantio(s) vinculado(s) e não pode ser excluída. Utilize a opção de inativar a unidade.`,
    };
  }
  return { permitido: true, totalVinculados: 0 };
}

/** RF14: Calcula status exibido da irrigação (pendente vencida = atrasada). */
export function getIrrigationComputedStatus(
  irrigacao: Irrigacao,
  todayIso: string = toIsoDate(),
): StatusIrrigacao {
  if (irrigacao.status === "realizada") return "realizada";
  if (irrigacao.dataPrevista < todayIso) return "atrasada";
  return "pendente";
}

/** RF16, RF17, RNF10: Gera alertas de irrigação e colheita (atrasados + até antecedenciaDias), ordenados por urgência. */
export function buildUrgentAlerts(params: {
  hortas: Horta[];
  plantios: Plantio[];
  irrigacoes: Irrigacao[];
  especies: Especie[];
  todayIso?: string;
  antecedenciaDias?: number;
}): AlertaOperacional[] {
  const todayIso = params.todayIso ?? toIsoDate();
  const antecedencia = params.antecedenciaDias ?? 1;
  const hortaMap = new Map(params.hortas.map((h) => [h.id, h]));
  const plantioMap = new Map(params.plantios.map((p) => [p.id, p]));
  const especieMap = new Map(params.especies.map((e) => [e.id, e]));

  const alertas: AlertaOperacional[] = [];

  for (const irr of params.irrigacoes) {
    if (irr.status === "realizada") continue;
    const plantio = plantioMap.get(irr.plantioId);
    if (!plantio || plantio.situacao === "colhido") continue;
    const horta = hortaMap.get(irr.hortaId);
    const especie = especieMap.get(plantio.especieId);
    if (!horta || !especie || !horta.ativa) continue;

    const diff = diffDaysIso(irr.dataPrevista, todayIso);
    if (diff <= antecedencia) {
      const urgencia = diff < 0 ? "atrasado" : diff === 0 ? "hoje" : "proximo";
      const textoUrgencia =
        diff < 0
          ? `ATRASADO · ${Math.abs(diff)} ${Math.abs(diff) === 1 ? "dia" : "dias"}`
          : diff === 0
            ? "HOJE · Rega prevista"
            : `EM ${diff} DIA · Irrigação próxima`;

      alertas.push({
        id: `alerta-irr-${irr.id}`,
        tipo: "irrigacao",
        hortaId: horta.id,
        hortaNome: horta.nome,
        plantioId: plantio.id,
        especieNome: especie.nomePopular,
        canteiro: plantio.canteiro,
        dataPrevista: irr.dataPrevista,
        diasDiferenca: diff,
        urgencia,
        textoUrgencia,
        irrigacaoId: irr.id,
      });
    }
  }

  for (const p of params.plantios) {
    if (p.situacao === "colhido") continue;
    const horta = hortaMap.get(p.hortaId);
    const especie = especieMap.get(p.especieId);
    if (!horta || !especie || !horta.ativa) continue;

    const diff = diffDaysIso(p.dataColheitaPrevista, todayIso);
    if (diff <= antecedencia) {
      const urgencia = diff < 0 ? "atrasado" : diff === 0 ? "hoje" : "proximo";
      const textoUrgencia =
        diff < 0
          ? `ATRASADO · Colheita há ${Math.abs(diff)} ${Math.abs(diff) === 1 ? "dia" : "dias"}`
          : diff === 0
            ? "HOJE · Colheita prevista"
            : `EM ${diff} DIA · Colheita próxima`;

      alertas.push({
        id: `alerta-col-${p.id}`,
        tipo: "colheita",
        hortaId: horta.id,
        hortaNome: horta.nome,
        plantioId: p.id,
        especieNome: especie.nomePopular,
        canteiro: p.canteiro,
        dataPrevista: p.dataColheitaPrevista,
        diasDiferenca: diff,
        urgencia,
        textoUrgencia,
      });
    }
  }

  // RF17: atrasados primeiro (mais antigo primeiro), depois data mais próxima.
  return alertas.sort((a, b) => {
    if (a.diasDiferenca !== b.diasDiferenca) return a.diasDiferenca - b.diasDiferenca;
    if (a.tipo !== b.tipo) return a.tipo === "irrigacao" ? -1 : 1;
    return a.hortaNome.localeCompare(b.hortaNome, "pt-BR");
  });
}

/** RF18, RF19, RF20: Valida registro de colheita e resolve situação do plantio. */
export function validateHarvestInput(
  plantio: Plantio,
  quantidade: number,
  dataColheita: string,
): void {
  validatePositiveNumber(quantidade, "quantidade", "quantidade colhida");
  if (!isValidIsoDate(dataColheita)) {
    throw new DomainError("A data da colheita informada é inválida.", {
      codigo: "VALIDACAO",
      campo: "dataColheita",
    });
  }
  if (dataColheita < plantio.dataPlantio) {
    throw new DomainError(
      `A data da colheita (${formatDateBr(dataColheita)}) não pode ser anterior à data do plantio (${formatDateBr(plantio.dataPlantio)}).`,
      {
        codigo: "REGRA_DE_NEGOCIO",
        campo: "dataColheita",
      },
    );
  }
}

export function resolvePlantingStatusAfterHarvest(
  situacaoSolicitada: SituacaoPlantio,
): SituacaoPlantio {
  return situacaoSolicitada === "colhido" ? "colhido" : "colhido_parcialmente";
}

/** RF22: Apenas unidades classificadas como viveiro podem cadastrar lotes de mudas. */
export function validateNurseryBatchCreation(horta: Horta): void {
  if (horta.tipoUnidade !== "viveiro") {
    throw new DomainError(
      `A unidade "${horta.nome}" está classificada como Horta. Apenas unidades do tipo Viveiro podem cadastrar lotes de mudas.`,
      {
        codigo: "REGRA_DE_NEGOCIO",
        campo: "viveiroId",
      },
    );
  }
}

/** RF23, RF24, RNF11: Valida baixa de mudas impedindo saldo negativo e mantendo saldo anterior. */
export function validateNurseryWithdrawal(lote: LoteMudas, quantidade: number): number {
  validatePositiveNumber(quantidade, "quantidade", "quantidade de mudas");
  if (quantidade > lote.saldoAtual) {
    throw new DomainError(
      `Quantidade solicitada (${quantidade}) excede o saldo disponível do lote ${lote.codigo} (${lote.saldoAtual} mudas). O saldo foi mantido intacto.`,
      {
        codigo: "REGRA_DE_NEGOCIO",
        campo: "quantidade",
        detalhes: { saldoDisponivel: lote.saldoAtual, solicitado: quantidade },
      },
    );
  }
  return lote.saldoAtual - quantidade;
}

/** RF05, RF06, RNF12: Controle de acesso por perfil. */
export function canAccessFeature(user: Usuario | null, feature: FeatureKey): {
  allowed: boolean;
  motivo?: string;
} {
  if (!user) {
    return {
      allowed: false,
      motivo: "Você precisa estar autenticado para acessar esta área do sistema.",
    };
  }

  switch (feature) {
    case "usuarios_gerenciar":
      if (user.perfil === "responsavel") {
        return {
          allowed: false,
          motivo:
            "Acesso restrito a Administradores e Administrador Hoot (RF06 / RNF12 LGPD). Responsáveis de horta não acessam dados pessoais nem cadastro de outros usuários.",
        };
      }
      return { allowed: true };

    case "especies_gerenciar":
      if (user.perfil === "responsavel") {
        return {
          allowed: false,
          motivo:
            "Apenas Administradores e Administrador Hoot podem cadastrar, editar ou inativar espécies do catálogo global.",
        };
      }
      return { allowed: true };

    // Espelha o backend: só o administrador cria e altera hortas (POST /hortas).
    case "hortas_gerenciar":
      if (user.perfil !== "admin") {
        return {
          allowed: false,
          motivo:
            user.perfil === "hoot"
              ? "O Administrador Hoot consulta as hortas, mas o cadastro e a alteração de dados estruturais são feitos pelo Administrador da horta."
              : "Apenas Administradores podem cadastrar ou alterar dados estruturais de hortas e viveiros.",
        };
      }
      return { allowed: true };

    // Espelha o backend: só o administrador cria responsáveis (POST /responsaveis).
    case "responsaveis_criar":
      if (user.perfil !== "admin") {
        return {
          allowed: false,
          motivo: "Apenas Administradores cadastram responsáveis de horta.",
        };
      }
      return { allowed: true };

    case "auditoria":
      if (user.perfil === "responsavel") {
        return {
          allowed: false,
          motivo:
            "A auditoria é restrita a Administradores e ao Administrador Hoot (RNF12 LGPD).",
        };
      }
      return { allowed: true };

    case "suporte_hoot":
      if (user.perfil !== "hoot") {
        return {
          allowed: false,
          motivo: "Área técnica reservada ao perfil Administrador Hoot.",
        };
      }
      return { allowed: true };

    default:
      return { allowed: true };
  }
}

/** Filtra unidades visíveis de acordo com o perfil do usuário. */
export function filterGardensByUser(user: Usuario | null, hortas: Horta[]): Horta[] {
  if (!user) return [];
  if (user.perfil === "hoot") return hortas;
  if (user.perfil === "admin") return hortas.filter((h) => h.adminId === user.id);
  return hortas.filter((h) => h.id === user.hortaId);
}

/** RF21 + RNF09: Gera conteúdo do resumo diário por e-mail da horta. */
export function buildDailyEmailDigest(
  horta: Horta,
  destinatarios: string[],
  alertasDaHorta: AlertaOperacional[],
  todayIso: string = toIsoDate(),
): string {
  const atrasados = alertasDaHorta.filter((a) => a.urgencia === "atrasado");
  const hoje = alertasDaHorta.filter((a) => a.urgencia === "hoje");
  const proximos = alertasDaHorta.filter((a) => a.urgencia === "proximo");

  const linhas = [
    `[Semeia · Resumo Diário] ${horta.nome} (${formatDateBr(todayIso)})`,
    `Destinatários: ${destinatarios.length ? destinatarios.join(", ") : "Nenhum responsável vinculado"}`,
    `------------------------------------------------------------`,
    `ATRASADOS (${atrasados.length}):`,
    ...(atrasados.length
      ? atrasados.map((a) => `  - [${a.textoUrgencia}] ${a.especieNome} (${a.canteiro})`)
      : ["  - Nenhuma tarefa atrasada."]),
    ``,
    `TAREFAS DE HOJE (${hoje.length}):`,
    ...(hoje.length
      ? hoje.map((a) => `  - [${a.textoUrgencia}] ${a.especieNome} (${a.canteiro})`)
      : ["  - Nenhuma tarefa prevista exatamente para hoje."]),
    ``,
    `PRÓXIMAS EM ATÉ 1 DIA (${proximos.length}):`,
    ...(proximos.length
      ? proximos.map((a) => `  - [${a.textoUrgencia}] ${a.especieNome} (${a.canteiro})`)
      : ["  - Sem pendências para amanhã."]),
  ];

  return linhas.join("\n");
}

/** RNF09: Política de retentativa de e-mail (a cada 15 minutos, máximo 3 tentativas). */
export function advanceEmailRetryAttempt(
  log: LogEmailResumo,
  simularSucesso: boolean,
  agora: Date = new Date(),
): LogEmailResumo {
  if (log.status === "enviado" || log.status === "falha_definitiva") {
    return log;
  }

  const novaTentativa = log.tentativas + 1;
  const dataHora = agora.toISOString();

  if (simularSucesso) {
    return {
      ...log,
      tentativas: novaTentativa,
      status: "enviado",
      proximaTentativaEm: undefined,
      ultimoErro: undefined,
      historico: [
        ...log.historico,
        {
          tentativa: novaTentativa,
          dataHora,
          sucesso: true,
          detalhe: "Resumo diário entregue com sucesso.",
        },
      ],
    };
  }

  const esgotou = novaTentativa >= log.maxTentativas;
  const proxima = esgotou
    ? undefined
    : new Date(agora.getTime() + log.intervaloMinutos * 60_000).toISOString();

  const erroMsg = esgotou
    ? `Falha definitiva após ${novaTentativa}/${log.maxTentativas} tentativas (SMTP timeout).`
    : `Falha na tentativa ${novaTentativa}/${log.maxTentativas}; novo reenvio agendado em ${log.intervaloMinutos} min.`;

  return {
    ...log,
    tentativas: novaTentativa,
    status: esgotou ? "falha_definitiva" : "aguardando_reenvio",
    proximaTentativaEm: proxima,
    ultimoErro: erroMsg,
    historico: [
      ...log.historico,
      {
        tentativa: novaTentativa,
        dataHora,
        sucesso: false,
        detalhe: erroMsg,
      },
    ],
  };
}

export function getTotalHarvestedByPlantio(colheitas: Colheita[], plantioId: string): number {
  return colheitas
    .filter((c) => c.plantioId === plantioId)
    .reduce((acc, c) => acc + c.quantidade, 0);
}
