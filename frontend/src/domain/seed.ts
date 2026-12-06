import { hashPassword } from "./crypto";
import {
  addDaysIso,
  buildDailyEmailDigest,
  buildUrgentAlerts,
  calculateExpectedHarvestDate,
  generateIrrigationTasks,
  normalizeText,
  toIsoDate,
} from "./rules";
import {
  type Colheita,
  type Especie,
  type Horta,
  type Irrigacao,
  type LogEmailResumo,
  type LoteMudas,
  type MovimentacaoMuda,
  type Plantio,
  type RegistroAuditoria,
  type SemeiaDatabase,
  type Usuario,
} from "./types";

export const PROJECT_TEAM = [
  { area: "Design", membros: ["Lucas Miranda", "Christophe", "Elias"] },
  { area: "Implementação", membros: ["Henrique", "Lucas Paes"] },
  { area: "Requisitos", membros: ["Aline", "Josiane"] },
  { area: "Entidade e Relacionamento", membros: ["Erik", "Waylan"] },
  { area: "Criação do slide", membros: ["Pedro Leão"] },
] as const;

/** Credenciais pré-configuradas para demonstração acadêmica (senhas armazenadas apenas como hash PBKDF2-SHA256). */
export const DEMO_CREDENTIALS = [
  {
    perfil: "hoot" as const,
    rotulo: "Christophe · Administrador Hoot",
    nome: "Christophe",
    email: "hoot@ufpa.br",
    senhaDemo: "SemeiaHoot2026!",
    resumo: "Acesso global ao sistema, parâmetros RNF, auditoria e suporte.",
  },
  {
    perfil: "admin" as const,
    rotulo: "Lucas Miranda · Administrador",
    nome: "Lucas Miranda",
    email: "lucas.miranda@cameta.org.br",
    senhaDemo: "AdminHortas2026!",
    resumo: "Gerencia suas hortas, viveiro, espécies e responsáveis.",
  },
  {
    perfil: "responsavel" as const,
    rotulo: "Elias · Responsável (Horta)",
    nome: "Elias",
    email: "elias@cameta.org.br",
    senhaDemo: "CampoHorta2026!",
    resumo: "Opera o dia a dia da Horta Bairro Brasília (plantio, rega, colheita).",
  },
  {
    perfil: "responsavel" as const,
    rotulo: "Henrique · Responsável (Viveiro)",
    nome: "Henrique",
    email: "henrique@cameta.org.br",
    senhaDemo: "ViveiroMudas2026!",
    resumo: "Coordena lotes de mudas e doações no Viveiro Tocantins.",
  },
];

export async function createInitialSeed(referenceDate: Date = new Date()): Promise<SemeiaDatabase> {
  const hoje = toIsoDate(referenceDate);

  const [hashHoot, hashAdmin1, hashAdmin2, hashResp1, hashResp2] = await Promise.all([
    hashPassword("SemeiaHoot2026!"),
    hashPassword("AdminHortas2026!"),
    hashPassword("AdminAline2026!"),
    hashPassword("CampoHorta2026!"),
    hashPassword("ViveiroMudas2026!"),
  ]);

  const usuarios: Usuario[] = [
    {
      id: "usr-hoot",
      nome: "Christophe",
      email: "hoot@ufpa.br",
      telefone: "(91) 99100-0001",
      perfil: "hoot",
      senhaHash: hashHoot,
      ativo: true,
      criadoEm: `${addDaysIso(hoje, -45)}T08:00:00.000Z`,
    },
    {
      id: "usr-admin-1",
      nome: "Lucas Miranda",
      email: "lucas.miranda@cameta.org.br",
      telefone: "(91) 99214-4410",
      perfil: "admin",
      senhaHash: hashAdmin1,
      ativo: true,
      criadoEm: `${addDaysIso(hoje, -40)}T09:15:00.000Z`,
    },
    {
      id: "usr-admin-2",
      nome: "Aline",
      email: "aline@cameta.org.br",
      telefone: "(91) 99381-2204",
      perfil: "admin",
      senhaHash: hashAdmin2,
      ativo: true,
      criadoEm: `${addDaysIso(hoje, -32)}T10:30:00.000Z`,
    },
    {
      id: "usr-resp-1",
      nome: "Elias",
      email: "elias@cameta.org.br",
      telefone: "(91) 99145-7721",
      perfil: "responsavel",
      senhaHash: hashResp1,
      ativo: true,
      criadoPorAdminId: "usr-admin-1",
      hortaId: "hor-1",
      criadoEm: `${addDaysIso(hoje, -30)}T14:00:00.000Z`,
    },
    {
      id: "usr-resp-2",
      nome: "Henrique",
      email: "henrique@cameta.org.br",
      telefone: "(91) 99208-8893",
      perfil: "responsavel",
      senhaHash: hashResp2,
      ativo: true,
      criadoPorAdminId: "usr-admin-1",
      hortaId: "hor-2",
      criadoEm: `${addDaysIso(hoje, -28)}T15:20:00.000Z`,
    },
  ];

  const hortas: Horta[] = [
    {
      id: "hor-1",
      codigo: "HRT-01",
      nome: "Horta Comunitária Brasília",
      tipoUnidade: "horta",
      localizacao: "Rua Coronel Raimundo Leão, Bairro Brasília · Cametá/PA",
      areaM2: 340,
      capacidadePlantas: 420,
      adminId: "usr-admin-1",
      responsavelPrincipalId: "usr-resp-1",
      notificacaoEmailAtiva: true,
      ativa: true,
      criadoEm: `${addDaysIso(hoje, -38)}T09:00:00.000Z`,
    },
    {
      id: "hor-2",
      codigo: "VIV-01",
      nome: "Viveiro Escola Tocantins",
      tipoUnidade: "viveiro",
      localizacao: "Campus UFPA Tocantins, Travessa Padre Prudêncio · Cametá/PA",
      areaM2: 260,
      capacidadePlantas: 550,
      adminId: "usr-admin-1",
      responsavelPrincipalId: "usr-resp-2",
      notificacaoEmailAtiva: true,
      ativa: true,
      criadoEm: `${addDaysIso(hoje, -35)}T11:00:00.000Z`,
    },
    {
      id: "hor-3",
      codigo: "HRT-02",
      nome: "Horta Escolar São João",
      tipoUnidade: "horta",
      localizacao: "Av. Inácio Moura, Bairro Nova Cametá · Cametá/PA",
      areaM2: 180,
      capacidadePlantas: 240,
      adminId: "usr-admin-1",
      responsavelPrincipalId: "usr-resp-1",
      notificacaoEmailAtiva: false,
      ativa: true,
      criadoEm: `${addDaysIso(hoje, -25)}T08:30:00.000Z`,
    },
    {
      id: "hor-4",
      codigo: "HRT-03",
      nome: "Horta Quilombola Pacoval",
      tipoUnidade: "horta",
      localizacao: "Estrada do Pacoval, Km 4 · Cametá/PA",
      areaM2: 410,
      capacidadePlantas: 500,
      adminId: "usr-admin-2",
      notificacaoEmailAtiva: true,
      ativa: true,
      criadoEm: `${addDaysIso(hoje, -20)}T10:00:00.000Z`,
    },
  ];

  const especiesRaw: Omit<Especie, "nomeNormalizado">[] = [
    {
      id: "esp-1",
      codigo: "ESP-01",
      nomePopular: "Jambu",
      nomeCientifico: "Acmella oleracea",
      tipo: "hortalica",
      cicloDias: 45,
      necessidadeAgua: "alta",
      intervaloIrrigacaoDias: 1,
      necessidadeLuz: "sol_pleno",
      imagemUrl: "/images/especie-jambu.jpg",
      ativa: true,
      criadoEm: `${addDaysIso(hoje, -40)}T08:00:00.000Z`,
      conteudoEducativo: {
        resumo: "Hortaliça amazônica emblemática rica em espilantol, de rebrote vigoroso e ciclo rápido.",
        preparoSolo: "Canteiro elevado com 30% de composto orgânico curtido ou húmus de minhoca e boa drenagem.",
        dicasRega: "Manter o solo úmido diariamente nas horas mais frescas (início da manhã ou fim da tarde), evitando encharcar o colo.",
        consorcio: ["Cebolinha", "Chicória-do-pará", "Alface crespa"],
        pragasComuns: "Pulgões em brotos jovens; controlar com calda de sabão neutro ou óleo de neem diluído.",
        colheitaPontoIdeal: "Entre 40 e 50 dias após o plantio, cortando as hastes com tesoura limpa a 5 cm do solo para estimular novos brotos.",
        importanciaAmbiental: "Valoriza a agrobiodiversidade paraense e garante renda e segurança alimentar em áreas urbanas de Cametá.",
      },
    },
    {
      id: "esp-2",
      codigo: "ESP-02",
      nomePopular: "Alface Crespa",
      nomeCientifico: "Lactuca sativa",
      tipo: "hortalica",
      cicloDias: 38,
      necessidadeAgua: "alta",
      intervaloIrrigacaoDias: 1,
      necessidadeLuz: "meia_sombra",
      imagemUrl: "/images/especie-alface.jpg",
      ativa: true,
      criadoEm: `${addDaysIso(hoje, -40)}T08:05:00.000Z`,
      conteudoEducativo: {
        resumo: "Folhosa sensível ao calor intenso da Amazônia; beneficia-se de sombrite 50% no horário de pico solar.",
        preparoSolo: "Solo leve, bem aerado, pH próximo a 6,0–6,5 e cobertura morta com palha seca para reter umidade.",
        dicasRega: "Regas diárias suaves na base das folhas, reduzindo risco de fungos foliares.",
        consorcio: ["Cenoura", "Rabanete", "Manjericão"],
        pragasComuns: "Lesmas e caracóis em períodos chuvosos; usar armadilhas de cinza vegetal ao redor do canteiro.",
        colheitaPontoIdeal: "Antes do pendoamento, quando a roseta estiver firme e volumosa (~35 a 42 dias).",
        importanciaAmbiental: "Permite rotação rápida de culturas e aproveitamento de composto orgânico gerado na própria escola.",
      },
    },
    {
      id: "esp-3",
      codigo: "ESP-03",
      nomePopular: "Tomate Cereja",
      nomeCientifico: "Solanum lycopersicum var. cerasiforme",
      tipo: "hortalica",
      cicloDias: 70,
      necessidadeAgua: "media",
      intervaloIrrigacaoDias: 2,
      necessidadeLuz: "sol_pleno",
      imagemUrl: "/images/especie-tomate.jpg",
      ativa: true,
      criadoEm: `${addDaysIso(hoje, -39)}T08:10:00.000Z`,
      conteudoEducativo: {
        resumo: "Cultivar rústica de alta produtividade em sistemas agroecológicos tutorados com bambu.",
        preparoSolo: "Cova profunda enriquecida com composto, cinza de madeira (potássio) e esterco bovino bem curtido.",
        dicasRega: "Irrigar a cada 2 dias diretamente no solo; evitar molhar as folhas para prevenir requeima.",
        consorcio: ["Manjericão", "Cravo-de-defunto", "Alho-poró"],
        pragasComuns: "Mosca-branca e broca-do-fruto; o consórcio com manjericão reduz significativamente a infestação.",
        colheitaPontoIdeal: "Frutos totalmente avermelhados ou alaranjados brilhantes, colhidos com cálice para maior durabilidade.",
        importanciaAmbiental: "Atrai polinizadores nativos e demonstra o manejo integrado de pragas sem agrotóxicos.",
      },
    },
    {
      id: "esp-4",
      codigo: "ESP-04",
      nomePopular: "Manjericão",
      nomeCientifico: "Ocimum basilicum",
      tipo: "erva_medicinal",
      cicloDias: 55,
      necessidadeAgua: "media",
      intervaloIrrigacaoDias: 2,
      necessidadeLuz: "sol_pleno",
      imagemUrl: "/images/especie-manjericao.jpg",
      ativa: true,
      criadoEm: `${addDaysIso(hoje, -38)}T08:15:00.000Z`,
      conteudoEducativo: {
        resumo: "Erva aromática e medicinal essencial como planta companheira para atrair abelhas sem ferrão.",
        preparoSolo: "Solo fértil e drenado; tolera bem canteiros mistos nas bordaduras da horta.",
        dicasRega: "Regar a cada 2 dias sem encharcar. Podar pendões florais se desejar prolongar a produção de folhas.",
        consorcio: ["Tomate cereja", "Pimentão", "Couve-manteiga"],
        pragasComuns: "Raramente atacado; atua como repelente natural de insetos indesejados.",
        colheitaPontoIdeal: "Podar os ramos superiores acima de um nó foliar a partir de 45–55 dias.",
        importanciaAmbiental: "Sustenta polinizadores nativos como meliponíneos e fortalece hortas biodiversas.",
      },
    },
    {
      id: "esp-5",
      codigo: "ESP-05",
      nomePopular: "Couve-manteiga",
      nomeCientifico: "Brassica oleracea var. acephala",
      tipo: "hortalica",
      cicloDias: 60,
      necessidadeAgua: "media",
      intervaloIrrigacaoDias: 2,
      necessidadeLuz: "sol_pleno",
      imagemUrl: "/images/especie-couve.jpg",
      ativa: true,
      criadoEm: `${addDaysIso(hoje, -37)}T08:20:00.000Z`,
      conteudoEducativo: {
        resumo: "Brássica perene de colheita contínua, rica em cálcio, ferro e fibras para merenda e consumo familiar.",
        preparoSolo: "Canteiro rico em matéria orgânica; amontoar terra ao redor do caule a cada 30 dias.",
        dicasRega: "Irrigação regular a cada 2 dias; em dias muito secos, reforçar a cobertura morta.",
        consorcio: ["Alface", "Coentro", "Hortelã"],
        pragasComuns: "Lagarta-da-couve e pulgão-cinzento; monitorar o verso das folhas e aplicar extrato de neem ou remoção manual.",
        colheitaPontoIdeal: "Retirar as folhas mais baixas e desenvolvidas mantendo o broto apical intacto.",
        importanciaAmbiental: "Produz alimento por meses seguidos na mesma cova, otimizando o uso do espaço comunitário.",
      },
    },
    {
      id: "esp-6",
      codigo: "ESP-06",
      nomePopular: "Quiabo",
      nomeCientifico: "Abelmoschus esculentus",
      tipo: "hortalica",
      cicloDias: 65,
      necessidadeAgua: "baixa",
      intervaloIrrigacaoDias: 4,
      necessidadeLuz: "sol_pleno",
      imagemUrl: "/images/especie-quiabo.jpg",
      ativa: true,
      criadoEm: `${addDaysIso(hoje, -36)}T08:25:00.000Z`,
      conteudoEducativo: {
        resumo: "Planta rústica altamente adaptada ao clima tropical de Cametá, tolerante ao calor intenso.",
        preparoSolo: "Solo profundo com espaçamento generoso (50×40 cm) e adubação orgânica de base.",
        dicasRega: "Necessidade hídrica baixa após estabelecimento; irrigar a cada 4 dias evitando excesso de água.",
        consorcio: ["Feijão-de-corda", "Milho crioulo", "Abóbora"],
        pragasComuns: "Pulgões e percevejos no início da floração.",
        colheitaPontoIdeal: "Colher cápsulas tenras com 8 a 12 cm antes de ficarem fibrosas (testar quebrando a ponta).",
        importanciaAmbiental: "Espécie resiliente de baixo consumo hídrico, ideal para demonstrar economia de água na horta.",
      },
    },
    {
      id: "esp-7",
      codigo: "ESP-07",
      nomePopular: "Açaizeiro",
      nomeCientifico: "Euterpe oleracea",
      tipo: "arvore_nativa",
      cicloDias: 180,
      necessidadeAgua: "alta",
      intervaloIrrigacaoDias: 2,
      necessidadeLuz: "meia_sombra",
      imagemUrl: "/images/especie-acai.jpg",
      ativa: true,
      criadoEm: `${addDaysIso(hoje, -35)}T08:30:00.000Z`,
      conteudoEducativo: {
        resumo: "Palmeira nativa da várzea amazônica manejada em viveiros para quintais agroflorestais e recomposição de margens.",
        preparoSolo: "Substrato de viveiro com terra preta, fibra de caroço de açaí triturada e esterco curtido em sacos de 2 kg.",
        dicasRega: "Manter as mudas sob sombrite 50% com rega a cada 2 dias até atingirem 40 cm de altura para doação.",
        consorcio: ["Cupuaçuzeiro", "Andiroba", "Cacau nativo"],
        pragasComuns: "Manchas foliares se houver excesso de umidade sem ventilação entre os sacos.",
        colheitaPontoIdeal: "Expedição de mudas do viveiro entre 150 e 180 dias, quando o sistema radicular estiver firme.",
        importanciaAmbiental: "Eixo central da sociobiodiversidade do Baixo Tocantins e recuperação de matas ciliares.",
      },
    },
    {
      id: "esp-8",
      codigo: "ESP-08",
      nomePopular: "Coentro-do-Pará",
      nomeCientifico: "Eryngium foetidum",
      tipo: "tempero",
      cicloDias: 50,
      necessidadeAgua: "media",
      intervaloIrrigacaoDias: 2,
      necessidadeLuz: "meia_sombra",
      imagemUrl: "/images/especie-coentro-para.jpg",
      ativa: true,
      criadoEm: `${addDaysIso(hoje, -34)}T08:35:00.000Z`,
      conteudoEducativo: {
        resumo: "Também chamado de chicória-do-pará, tempero indispensável na culinária regional amazônica.",
        preparoSolo: "Canteiro sombreado rico em composto orgânico fino.",
        dicasRega: "Manter umidade moderada a cada 2 dias; tolera períodos chuvosos melhor que o coentro comum.",
        consorcio: ["Jambu", "Cebolinha", "Pimenta-de-cheiro"],
        pragasComuns: "Baixa incidência de pragas devido ao aroma intenso das folhas.",
        colheitaPontoIdeal: "Folhas basais bem expandidas aos 45–50 dias; cortar próximo à base.",
        importanciaAmbiental: "Preserva saberes alimentares tradicionais em oficinas de educação ambiental.",
      },
    },
  ];

  const especies: Especie[] = especiesRaw.map((e) => ({
    ...e,
    nomeNormalizado: normalizeText(e.nomePopular),
  }));

  const plantiosBase: Array<{
    id: string;
    codigo: string;
    hortaId: string;
    especieId: string;
    canteiro: string;
    offsetPlantio: number;
    quantidade: number;
    situacao: Plantio["situacao"];
    loteOrigemId?: string;
    criadoPorId: string;
  }> = [
    {
      id: "plt-1",
      codigo: "PLT-101",
      hortaId: "hor-1",
      especieId: "esp-1", // Jambu ciclo 45
      canteiro: "Canteiro A1",
      offsetPlantio: -24,
      quantidade: 120,
      situacao: "em_andamento",
      loteOrigemId: "lot-1",
      criadoPorId: "usr-resp-1",
    },
    {
      id: "plt-2",
      codigo: "PLT-102",
      hortaId: "hor-1",
      especieId: "esp-2", // Alface ciclo 38 -> colheita amanha!
      canteiro: "Canteiro B2",
      offsetPlantio: -37,
      quantidade: 95,
      situacao: "colhido_parcialmente",
      criadoPorId: "usr-resp-1",
    },
    {
      id: "plt-3",
      codigo: "PLT-103",
      hortaId: "hor-1",
      especieId: "esp-3", // Tomate ciclo 70
      canteiro: "Canteiro C1",
      offsetPlantio: -18,
      quantidade: 60,
      situacao: "em_andamento",
      criadoPorId: "usr-admin-1",
    },
    {
      id: "plt-4",
      codigo: "PLT-104",
      hortaId: "hor-2",
      especieId: "esp-7", // Açaizeiro ciclo 180
      canteiro: "Bancada Sombrite 2",
      offsetPlantio: -42,
      quantidade: 180,
      situacao: "em_andamento",
      loteOrigemId: "lot-3",
      criadoPorId: "usr-resp-2",
    },
    {
      id: "plt-5",
      codigo: "PLT-105",
      hortaId: "hor-3",
      especieId: "esp-5", // Couve ciclo 60 -> colheita hoje!
      canteiro: "Canteiro Escolar 1",
      offsetPlantio: -60,
      quantidade: 70,
      situacao: "em_andamento",
      criadoPorId: "usr-admin-1",
    },
    {
      id: "plt-6",
      codigo: "PLT-106",
      hortaId: "hor-1",
      especieId: "esp-6", // Quiabo ciclo 65 (já colhido)
      canteiro: "Canteiro D3",
      offsetPlantio: -72,
      quantidade: 80,
      situacao: "colhido",
      criadoPorId: "usr-resp-1",
    },
    {
      id: "plt-7",
      codigo: "PLT-107",
      hortaId: "hor-4",
      especieId: "esp-4", // Manjericão ciclo 55
      canteiro: "Canteiro Central",
      offsetPlantio: -14,
      quantidade: 110,
      situacao: "em_andamento",
      criadoPorId: "usr-admin-2",
    },
  ];

  const especieMap = new Map(especies.map((e) => [e.id, e]));

  const plantios: Plantio[] = plantiosBase.map((pb) => {
    const esp = especieMap.get(pb.especieId)!;
    const dataPlantio = addDaysIso(hoje, pb.offsetPlantio);
    return {
      id: pb.id,
      codigo: pb.codigo,
      hortaId: pb.hortaId,
      especieId: pb.especieId,
      canteiro: pb.canteiro,
      dataPlantio,
      dataColheitaPrevista: calculateExpectedHarvestDate(dataPlantio, esp.cicloDias),
      quantidade: pb.quantidade,
      situacao: pb.situacao,
      loteOrigemId: pb.loteOrigemId,
      criadoPorId: pb.criadoPorId,
      criadoEm: `${dataPlantio}T08:00:00.000Z`,
      atualizadoEm: `${dataPlantio}T08:00:00.000Z`,
    };
  });

  // Gera irrigações e marca como realizadas as antigas, deixando propositalmente 2 atrasadas para RF14/RF16/RF17.
  const irrigacoes: Irrigacao[] = [];
  for (const p of plantios) {
    const esp = especieMap.get(p.especieId)!;
    const geradas = generateIrrigationTasks(p, esp);
    for (const irr of geradas) {
      if (p.situacao === "colhido") {
        irrigacoes.push({
          ...irr,
          status: "realizada",
          dataRealizada: irr.dataPrevista,
          horaRealizada: "07:15",
          realizadaPorId: "usr-resp-1",
          realizadaPorNome: "Elias",
        });
        continue;
      }

      // Deixa plt-1 com atraso de 2 dias e 1 dia, e plt-3 com atraso de 1 dia
      const isDelayedSample =
        (p.id === "plt-1" && (irr.dataPrevista === addDaysIso(hoje, -2) || irr.dataPrevista === addDaysIso(hoje, -1))) ||
        (p.id === "plt-3" && irr.dataPrevista === addDaysIso(hoje, -1));

      if (irr.dataPrevista < hoje && !isDelayedSample) {
        const respNome = p.hortaId === "hor-2" ? "Henrique" : "Elias";
        const respId = p.hortaId === "hor-2" ? "usr-resp-2" : "usr-resp-1";
        irrigacoes.push({
          ...irr,
          status: "realizada",
          dataRealizada: irr.dataPrevista,
          horaRealizada: "07:30",
          realizadaPorId: respId,
          realizadaPorNome: respNome,
        });
      } else {
        irrigacoes.push(irr);
      }
    }
  }

  const colheitas: Colheita[] = [
    {
      id: "col-1",
      plantioId: "plt-6",
      hortaId: "hor-1",
      especieId: "esp-6",
      quantidade: 38.5,
      unidade: "kg",
      dataColheita: addDaysIso(hoje, -6),
      destino: "merenda_escolar",
      observacoes: "Entrega integral para a Escola Municipal São José.",
      registradaPorId: "usr-resp-1",
      registradaPorNome: "Elias",
      criadoEm: `${addDaysIso(hoje, -6)}T10:40:00.000Z`,
    },
    {
      id: "col-2",
      plantioId: "plt-2",
      hortaId: "hor-1",
      especieId: "esp-2",
      quantidade: 24,
      unidade: "macos",
      dataColheita: addDaysIso(hoje, -3),
      destino: "doacao_familias",
      observacoes: "Colheita parcial dos canteiros laterais para 12 famílias.",
      registradaPorId: "usr-resp-1",
      registradaPorNome: "Elias",
      criadoEm: `${addDaysIso(hoje, -3)}T09:15:00.000Z`,
    },
    {
      id: "col-3",
      plantioId: "plt-1",
      hortaId: "hor-1",
      especieId: "esp-1",
      quantidade: 18,
      unidade: "macos",
      dataColheita: addDaysIso(hoje, -9),
      destino: "feira_solidaria",
      observacoes: "Desbaste de ramos vigorosos para feira agroecológica.",
      registradaPorId: "usr-admin-1",
      registradaPorNome: "Lucas Miranda",
      criadoEm: `${addDaysIso(hoje, -9)}T11:00:00.000Z`,
    },
  ];

  const lotesMudas: LoteMudas[] = [
    {
      id: "lot-1",
      codigo: "LOT-2026-01",
      viveiroId: "hor-2",
      especieId: "esp-1",
      quantidadeInicial: 300,
      saldoAtual: 145,
      dataProducao: addDaysIso(hoje, -30),
      observacoes: "Bandejas de 128 células em substrato orgânico de açaí.",
      criadoPorId: "usr-resp-2",
      criadoEm: `${addDaysIso(hoje, -30)}T08:30:00.000Z`,
    },
    {
      id: "lot-2",
      codigo: "LOT-2026-02",
      viveiroId: "hor-2",
      especieId: "esp-2",
      quantidadeInicial: 240,
      saldoAtual: 190,
      dataProducao: addDaysIso(hoje, -15),
      observacoes: "Mudas aclimatadas sob sombrite 50%.",
      criadoPorId: "usr-resp-2",
      criadoEm: `${addDaysIso(hoje, -15)}T09:00:00.000Z`,
    },
    {
      id: "lot-3",
      codigo: "LOT-2026-03",
      viveiroId: "hor-2",
      especieId: "esp-7",
      quantidadeInicial: 400,
      saldoAtual: 220,
      dataProducao: addDaysIso(hoje, -55),
      observacoes: "Mudas de açaizeiro para reflorestamento de quintais.",
      criadoPorId: "usr-admin-1",
      criadoEm: `${addDaysIso(hoje, -55)}T10:15:00.000Z`,
    },
    {
      id: "lot-4",
      codigo: "LOT-2026-04",
      viveiroId: "hor-2",
      especieId: "esp-5",
      quantidadeInicial: 150,
      saldoAtual: 85,
      dataProducao: addDaysIso(hoje, -21),
      observacoes: "Propágulos selecionados de couve-manteiga.",
      criadoPorId: "usr-resp-2",
      criadoEm: `${addDaysIso(hoje, -21)}T14:20:00.000Z`,
    },
  ];

  const movimentacoesMudas: MovimentacaoMuda[] = [
    {
      id: "mov-1",
      loteId: "lot-1",
      viveiroId: "hor-2",
      tipo: "plantio",
      quantidade: 120,
      destinoDescricao: "Plantio PLT-101 · Horta Comunitária Brasília",
      hortaDestinoId: "hor-1",
      plantioDestinoId: "plt-1",
      dataMovimentacao: addDaysIso(hoje, -24),
      responsavelId: "usr-resp-2",
      responsavelNome: "Henrique",
      criadoEm: `${addDaysIso(hoje, -24)}T08:10:00.000Z`,
    },
    {
      id: "mov-2",
      loteId: "lot-1",
      viveiroId: "hor-2",
      tipo: "doacao",
      quantidade: 35,
      destinoDescricao: "Doação para Associação de Moradores da Aldeia",
      dataMovimentacao: addDaysIso(hoje, -12),
      responsavelId: "usr-resp-2",
      responsavelNome: "Henrique",
      criadoEm: `${addDaysIso(hoje, -12)}T16:00:00.000Z`,
    },
    {
      id: "mov-3",
      loteId: "lot-3",
      viveiroId: "hor-2",
      tipo: "plantio",
      quantidade: 180,
      destinoDescricao: "Plantio PLT-104 · Viveiro Escola Tocantins",
      hortaDestinoId: "hor-2",
      plantioDestinoId: "plt-4",
      dataMovimentacao: addDaysIso(hoje, -42),
      responsavelId: "usr-resp-2",
      responsavelNome: "Henrique",
      criadoEm: `${addDaysIso(hoje, -42)}T09:00:00.000Z`,
    },
  ];

  const auditoria: RegistroAuditoria[] = [
    {
      id: "aud-1",
      dataHora: `${addDaysIso(hoje, -24)}T08:05:00.000Z`,
      usuarioId: "usr-resp-1",
      usuarioNome: "Elias",
      usuarioPerfil: "responsavel",
      entidade: "plantio",
      entidadeId: "plt-1",
      hortaId: "hor-1",
      acao: "criacao",
      resumo: "Registrou plantio PLT-101 de 120 mudas de Jambu no Canteiro A1 (Horta Brasília).",
    },
    {
      id: "aud-2",
      dataHora: `${addDaysIso(hoje, -6)}T10:40:00.000Z`,
      usuarioId: "usr-resp-1",
      usuarioNome: "Elias",
      usuarioPerfil: "responsavel",
      entidade: "colheita",
      entidadeId: "col-1",
      hortaId: "hor-1",
      acao: "criacao",
      resumo: "Registrou colheita de 38.5 kg de Quiabo (PLT-106) destinada à merenda escolar.",
    },
    {
      id: "aud-3",
      dataHora: `${addDaysIso(hoje, -1)}T07:32:00.000Z`,
      usuarioId: "usr-resp-2",
      usuarioNome: "Henrique",
      usuarioPerfil: "responsavel",
      entidade: "irrigacao",
      entidadeId: "plt-4",
      hortaId: "hor-2",
      acao: "irrigacao_registrada",
      resumo: "Confirmou irrigação da Bancada Sombrite 2 (Açaizeiro · Viveiro Tocantins).",
    },
    {
      id: "aud-4",
      dataHora: `${addDaysIso(hoje, -12)}T16:00:00.000Z`,
      usuarioId: "usr-resp-2",
      usuarioNome: "Henrique",
      usuarioPerfil: "responsavel",
      entidade: "viveiro",
      entidadeId: "lot-1",
      hortaId: "hor-2",
      acao: "baixa_mudas",
      resumo: "Baixou 35 mudas de Jambu (LOT-2026-01) para doação comunitária.",
    },
  ];

  const alertasAtivos = buildUrgentAlerts({
    hortas,
    plantios,
    irrigacoes,
    especies,
    todayIso: hoje,
    antecedenciaDias: 1,
  });

  const alertasHor1 = alertasAtivos.filter((a) => a.hortaId === "hor-1");
  const alertasHor2 = alertasAtivos.filter((a) => a.hortaId === "hor-2");

  const logsEmail: LogEmailResumo[] = [
    {
      id: "eml-1",
      hortaId: "hor-1",
      hortaNome: "Horta Comunitária Brasília",
      destinatarios: ["elias@cameta.org.br"],
      dataReferencia: hoje,
      status: "aguardando_reenvio",
      tentativas: 1,
      maxTentativas: 3,
      intervaloMinutos: 15,
      proximaTentativaEm: new Date(referenceDate.getTime() + 15 * 60_000).toISOString(),
      ultimoErro: "Falha na tentativa 1/3; novo reenvio agendado em 15 min (SMTP timeout simulado).",
      conteudoResumo: buildDailyEmailDigest(hortas[0], ["elias@cameta.org.br"], alertasHor1, hoje),
      historico: [
        {
          tentativa: 1,
          dataHora: `${hoje}T06:00:00.000Z`,
          sucesso: false,
          detalhe: "Conexão SMTP expirada ao enviar resumo diário às 06:00.",
        },
      ],
    },
    {
      id: "eml-2",
      hortaId: "hor-2",
      hortaNome: "Viveiro Escola Tocantins",
      destinatarios: ["henrique@cameta.org.br"],
      dataReferencia: hoje,
      status: "enviado",
      tentativas: 1,
      maxTentativas: 3,
      intervaloMinutos: 15,
      conteudoResumo: buildDailyEmailDigest(hortas[1], ["henrique@cameta.org.br"], alertasHor2, hoje),
      historico: [
        {
          tentativa: 1,
          dataHora: `${hoje}T06:01:00.000Z`,
          sucesso: true,
          detalhe: "Resumo diário entregue com sucesso via modo console.",
        },
      ],
    },
  ];

  return {
    versao: 1,
    configuracao: {
      tempoRespostaMaxSegundos: 3,
      alertaAntecedenciaDias: 1,
      emailReenvioIntervaloMin: 15,
      emailReenvioMaxTentativas: 3,
    },
    usuarios,
    especies,
    hortas,
    plantios,
    irrigacoes,
    colheitas,
    lotesMudas,
    movimentacoesMudas,
    auditoria,
    logsEmail,
  };
}
