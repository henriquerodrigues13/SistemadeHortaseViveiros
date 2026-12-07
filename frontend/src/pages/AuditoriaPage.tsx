import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, ClipboardCheck, Search, Wrench } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { normalizeText } from "@/domain/rules";
import { useAuditoria } from "@/services/api/hooks";
import { ENTIDADE_LABEL, formatarDataHoraUtcMenos3 } from "@/services/api/mappers/auditoria";
import { useSemeia } from "@/services/store";

/** Registros por página. A API aceita até 500. */
const LIMITE = 25;

export function AuditoriaPage() {
  // Usado só pelo painel do Administrador Hoot (parâmetros locais, ver fase 7).
  const { db, currentUser } = useSemeia();
  const [busca, setBusca] = useState("");
  const [entidadeFiltro, setEntidadeFiltro] = useState("todas");
  const [operacaoFiltro, setOperacaoFiltro] = useState("todas");
  const [pagina, setPagina] = useState(0);

  const { data: registros = [], error, isPlaceholderData } = useAuditoria({
    entidade: entidadeFiltro === "todas" ? undefined : (entidadeFiltro as "plantio" | "irrigacao"),
    operacao: operacaoFiltro === "todas" ? undefined : (operacaoFiltro as "criar" | "alterar" | "remover"),
    limite: LIMITE,
    deslocamento: pagina * LIMITE,
  });

  // A API não busca por texto: o filtro de texto vale só para a página carregada.
  const filtrados = useMemo(() => {
    const q = normalizeText(busca);
    if (!q) return registros;
    return registros.filter(
      (a) => normalizeText(a.resumo).includes(q) || normalizeText(a.usuarioNome).includes(q),
    );
  }, [registros, busca]);

  const mudarEntidade = (valor: string) => {
    setEntidadeFiltro(valor);
    setPagina(0);
  };

  const mudarOperacao = (valor: string) => {
    setOperacaoFiltro(valor);
    setPagina(0);
  };

  const temProxima = registros.length === LIMITE && !isPlaceholderData;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-foreground">
            {currentUser?.perfil === "hoot"
              ? "Auditoria e Suporte Técnico (Hoot)"
              : "Trilha de Auditoria das Operações"}
          </h1>
          <p className="text-sm text-muted-foreground">
            Registro permanente de data, hora e usuário responsável por criações, alterações e remoções de plantios e irrigações. Horários em UTC-3.
          </p>
        </div>
      </div>

      {/* Painel exclusivo do Administrador Hoot */}
      {currentUser?.perfil === "hoot" && db ? (
        <section className="rounded-xl border bg-card p-5 flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <Wrench className="size-4 text-primary" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold text-foreground">
              Parâmetros operacionais do sistema (Administrador Hoot)
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="rounded-lg bg-surface-subtle/70 p-3 flex flex-col gap-0.5">
              <span className="text-muted-foreground">Tempo máx. busca e agenda</span>
              <strong className="font-mono text-base text-foreground">
                ≤ {db.configuracao.tempoRespostaMaxSegundos}s
              </strong>
            </div>
            <div className="rounded-lg bg-surface-subtle/70 p-3 flex flex-col gap-0.5">
              <span className="text-muted-foreground">Antecedência de alertas</span>
              <strong className="font-mono text-base text-foreground">
                {db.configuracao.alertaAntecedenciaDias} dia
              </strong>
            </div>
            <div className="rounded-lg bg-surface-subtle/70 p-3 flex flex-col gap-0.5">
              <span className="text-muted-foreground">Intervalo de reenvio e-mail</span>
              <strong className="font-mono text-base text-foreground">
                {db.configuracao.emailReenvioIntervaloMin} min
              </strong>
            </div>
            <div className="rounded-lg bg-surface-subtle/70 p-3 flex flex-col gap-0.5">
              <span className="text-muted-foreground">Máximo de tentativas</span>
              <strong className="font-mono text-base text-foreground">
                {db.configuracao.emailReenvioMaxTentativas} tentativas
              </strong>
            </div>
          </div>
        </section>
      ) : null}

      {/* Filtros */}
      <div className="rounded-xl border bg-card p-4 grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className="sm:col-span-5 relative">
          <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <Input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Filtrar nesta página por usuário ou descrição..."
            aria-label="Filtrar registros de auditoria"
            className="pl-9"
          />
        </div>
        <div className="sm:col-span-3">
          <Select value={entidadeFiltro} onValueChange={mudarEntidade}>
            <SelectTrigger aria-label="Filtrar por módulo">
              <SelectValue placeholder="Todos os módulos" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="todas">Todos os módulos</SelectItem>
                <SelectItem value="plantio">Plantios</SelectItem>
                <SelectItem value="irrigacao">Irrigações</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
        <div className="sm:col-span-4">
          <Select value={operacaoFiltro} onValueChange={mudarOperacao}>
            <SelectTrigger aria-label="Filtrar por operação">
              <SelectValue placeholder="Todas as operações" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="todas">Todas as operações</SelectItem>
                <SelectItem value="criar">Criação</SelectItem>
                <SelectItem value="alterar">Alteração</SelectItem>
                <SelectItem value="remover">Remoção</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error.message}</AlertDescription>
        </Alert>
      ) : null}

      {/* Tabela */}
      <section className="rounded-xl border bg-card overflow-hidden">
        <Table>
          <TableHeader className="bg-surface-subtle/60">
            <TableRow>
              <TableHead>Data e hora (UTC-3)</TableHead>
              <TableHead>Usuário</TableHead>
              <TableHead>Módulo</TableHead>
              <TableHead>Operação registrada</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtrados.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="text-center py-8 text-muted-foreground">
                  Nenhum evento encontrado.
                </TableCell>
              </TableRow>
            ) : (
              filtrados.map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="font-mono text-xs whitespace-nowrap">
                    {formatarDataHoraUtcMenos3(a.dataHoraUtc)}
                  </TableCell>
                  <TableCell className="text-xs font-semibold text-foreground">
                    {a.usuarioNome}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-xs gap-1">
                      <ClipboardCheck className="size-3" aria-hidden="true" />
                      {ENTIDADE_LABEL[a.entidade]}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-sm text-foreground">
                    {a.resumo}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </section>

      {/* Paginação (a API não informa o total: a próxima página existe se esta veio cheia) */}
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="text-muted-foreground">Página {pagina + 1}</span>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={pagina === 0}
            onClick={() => setPagina((p) => Math.max(0, p - 1))}
          >
            <ChevronLeft data-icon="inline-start" />
            Anterior
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!temProxima}
            onClick={() => setPagina((p) => p + 1)}
          >
            Próxima
            <ChevronRight data-icon="inline-end" />
          </Button>
        </div>
      </div>
    </div>
  );
}
