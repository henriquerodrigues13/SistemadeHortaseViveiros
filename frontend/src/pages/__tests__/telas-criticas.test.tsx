// @vitest-environment jsdom
/**
 * Telas críticas com a API substituída por dados controlados (hooks mockados).
 * Cobre o que o backend decide e a tela precisa mostrar: login recusado, capacidade excedida,
 * colheita que encerra o plantio e doação acima do saldo.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { DomainError, type Especie, type Horta, type LoteMudas, type Plantio } from "@/domain/types";

const mocks = vi.hoisted(() => ({
  criarPlantio: vi.fn(),
  criarColheita: vi.fn(),
  registrarDoacao: vi.fn(),
  login: vi.fn(),
}));

const horta = {
  id: "2",
  codigo: "#2",
  nome: "Horta Central",
  tipoUnidade: "horta",
  localizacao: "Cametá",
  areaM2: 200,
  capacidadePlantas: 50,
  adminId: "",
  notificacaoEmailAtiva: true,
  ativa: true,
  criadoEm: "",
  ocupacao: 45,
  capacidadeLivre: 5,
} as Horta;

const viveiro = { ...horta, id: "3", codigo: "#3", nome: "Viveiro Comunitário", tipoUnidade: "viveiro" } as Horta;

const especie = {
  id: "1",
  codigo: "#1",
  nomePopular: "Couve",
  nomeNormalizado: "couve",
  nomeCientifico: "",
  tipo: "hortalica",
  cicloDias: 30,
  necessidadeAgua: "alta",
  necessidadeLuz: "sol_pleno",
  imagemUrl: "",
  ativa: true,
  criadoEm: "",
  conteudoEducativo: { resumo: "", preparoSolo: "", dicasIrrigacao: "" },
} as unknown as Especie;

const plantio = {
  id: "9",
  codigo: "#9",
  hortaId: "2",
  especieId: "1",
  canteiro: "",
  dataPlantio: "2026-11-01",
  dataColheitaPrevista: "2026-12-01",
  quantidade: 40,
  situacao: "em_andamento",
  criadoPorId: "",
  criadoEm: "",
  atualizadoEm: "",
} as Plantio;

const lote = {
  id: "3",
  codigo: "#3",
  viveiroId: "3",
  especieId: "1",
  quantidadeInicial: 120,
  saldoAtual: 10,
  dataProducao: "2026-11-01",
  criadoPorId: "",
  criadoEm: "",
} as LoteMudas;

vi.mock("@/services/session", () => ({
  useSession: () => ({ user: null, loading: false, login: mocks.login, logout: vi.fn() }),
}));

vi.mock("@/services/api/hooks", () => ({
  useHortas: () => ({ data: [horta, viveiro] }),
  useEspecies: () => ({ data: [especie] }),
  useAgenda: () => ({
    data: { plantios: [plantio], eventos: [], irrigacoes: [], historico: [] },
    isLoading: false,
  }),
  useLotes: () => ({ data: [lote], error: undefined }),
  useMovimentacoes: () => ({ data: [], isLoading: false }),
  useColheitas: () => ({ data: [], isLoading: false }),
  useAuditoria: () => ({ data: [], isPlaceholderData: false }),
  useAlterarDataPlantio: () => ({ mutateAsync: vi.fn() }),
  useExcluirPlantio: () => ({ mutateAsync: vi.fn() }),
  useCriarPlantio: () => ({ mutateAsync: mocks.criarPlantio }),
  useCriarColheita: () => ({ mutateAsync: mocks.criarColheita }),
  useCriarLote: () => ({ mutateAsync: vi.fn() }),
  useRegistrarDoacao: () => ({ mutateAsync: mocks.registrarDoacao }),
}));

beforeAll(() => {
  // Radix (Select e Dialog) e motion dependem destas APIs do navegador, ausentes no jsdom.
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.releasePointerCapture = () => undefined;
  Element.prototype.scrollIntoView = () => undefined;
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

/** Escolhe uma opção de um Select do Radix pelo teclado. */
function escolher(gatilho: HTMLElement, opcao: string) {
  // jsdom não entrega pointerType; o Radix também abre com Enter no gatilho.
  fireEvent.keyDown(gatilho, { key: "Enter", code: "Enter" });
  fireEvent.click(screen.getByRole("option", { name: opcao }));
}

async function renderizar(ui: React.ReactElement) {
  const { default: _ignorado, ...rest } = { default: null };
  void _ignorado;
  void rest;
  return render(<MemoryRouter>{ui}</MemoryRouter>);
}

describe("login", () => {
  it("mostra a mensagem da API quando o login é recusado", async () => {
    mocks.login.mockRejectedValueOnce(
      new DomainError("E-mail ou senha inválidos.", { codigo: "NAO_AUTORIZADO" }),
    );
    const { LoginPage } = await import("@/pages/LoginPage");
    await renderizar(<LoginPage />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/e-mail/i), "pessoa@exemplo.org");
    await user.type(screen.getByLabelText(/senha/i), "errada");
    await user.click(screen.getByRole("button", { name: /entrar no painel/i }));
    expect(await screen.findByText("E-mail ou senha inválidos.")).toBeTruthy();
  });
});

describe("plantio", () => {
  it("mostra o erro de capacidade da API no formulário", async () => {
    mocks.criarPlantio.mockRejectedValueOnce(
      new DomainError(
        "Quantidade acima da capacidade livre da horta. Capacidade disponível: 5.",
        { codigo: "REGRA_DE_NEGOCIO", campo: "quantidade", detalhes: { capacidade_livre: 5 } },
      ),
    );
    const { PlantiosPage } = await import("@/pages/PlantiosPage");
    await renderizar(<PlantiosPage />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /registrar plantio/i }));
    await user.click(await screen.findByRole("button", { name: /salvar plantio/i }));
    expect(
      await screen.findByText(/Capacidade disponível: 5/),
    ).toBeTruthy();
    expect(mocks.criarPlantio).toHaveBeenCalledTimes(1);
  });
});

describe("colheita", () => {
  it("envia encerra_plantio quando a pessoa responde que é a última colheita", async () => {
    mocks.criarColheita.mockResolvedValueOnce({});
    const { ColheitasPage } = await import("@/pages/ColheitasPage");
    await renderizar(<ColheitasPage />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /registrar colheita/i }));
    const dialogo = await screen.findByRole("dialog");
    escolher(dialogo.querySelector("#col-sit") as HTMLElement, "Sim, encerrar o plantio");
    await user.click(screen.getByRole("button", { name: /salvar colheita/i }));
    await waitFor(() => expect(mocks.criarColheita).toHaveBeenCalledTimes(1));
    expect(mocks.criarColheita.mock.calls[0][0]).toMatchObject({ ultimaColheita: true });
  });
});

describe("viveiro", () => {
  it("mostra o saldo da API quando a doação passa do estoque", async () => {
    mocks.registrarDoacao.mockRejectedValueOnce(
      new DomainError("Quantidade acima do estoque do lote. Saldo disponível: 10.", {
        codigo: "REGRA_DE_NEGOCIO",
        campo: "quantidade",
        detalhes: { saldo: 10, quantidade_informada: 50 },
      }),
    );
    const { ViveiroPage } = await import("@/pages/ViveiroPage");
    await renderizar(<ViveiroPage />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /destinar \/ doar/i }));
    const quantidade = await screen.findByLabelText("Quantidade");
    await user.clear(quantidade);
    await user.type(quantidade, "50");
    await user.type(screen.getByLabelText(/descrição do destino/i), "Famílias do bairro");
    await user.click(screen.getByRole("button", { name: /confirmar baixa/i }));
    expect(await screen.findByText(/Saldo disponível: 10\./)).toBeTruthy();
    expect(mocks.registrarDoacao).toHaveBeenCalledTimes(1);
  });
});
