import { useMemo, useState } from "react";
import { ClipboardCheck, RotateCcw, Search, Wrench } from "lucide-react";
import { toast } from "sonner";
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
import { PERFIL_LABEL } from "@/domain/labels";
import { formatDateTimeBr, normalizeText } from "@/domain/rules";
import type { RegistroAuditoria } from "@/domain/types";
import { useSemeia } from "@/services/store";

const ENTIDADE_LABEL: Record<RegistroAuditoria["entidade"], string> = {
  plantio: "Plantio",
  irrigacao: "Irrigação",
  colheita: "Colheita",
  especie: "Espécie",
  horta: "Horta / Viveiro",
  usuario: "Usuário",
  viveiro: "Viveiro",
  notificacao: "Notificação",
};

export function AuditoriaPage() {
  const { db, currentUser, visibleAuditoria, resetDemoData } = useSemeia();
  const [busca, setBusca] = useState("");
  const [entidadeFiltro, setEntidadeFiltro] = useState("todas");

  const filtrados = useMemo(() => {
    const q = normalizeText(busca);
    return visibleAuditoria.filter((a) => {
      if (entidadeFiltro !== "todas" && a.entidade !== entidadeFiltro) return false;
      if (!q) return true;
      return (
        normalizeText(a.resumo).includes(q) ||
        normalizeText(a.usuarioNome).includes(q)
      );
    });
  }, [visibleAuditoria, busca, entidadeFiltro]);

  const handleReset = async () => {
    await resetDemoData();
    toast.success("Dados de demonstração restaurados para o estado inicial.");
  };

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
            Registro permanente de data, hora e usuário responsável por criações, edições, irrigações, colheitas e baixas de mudas.
          </p>
        </div>

        <Button type="button" variant="outline" onClick={handleReset} className="shrink-0">
          <RotateCcw data-icon="inline-start" />
          Restaurar dados de demonstração
        </Button>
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
        <div className="sm:col-span-7 relative">
          <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <Input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Filtrar por usuário ou descrição..."
            aria-label="Filtrar registros de auditoria"
            className="pl-9"
          />
        </div>
        <div className="sm:col-span-5">
          <Select value={entidadeFiltro} onValueChange={setEntidadeFiltro}>
            <SelectTrigger aria-label="Filtrar por módulo">
              <SelectValue placeholder="Todos os módulos" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="todas">Todos os módulos ({filtrados.length})</SelectItem>
                <SelectItem value="plantio">Plantios</SelectItem>
                <SelectItem value="irrigacao">Irrigações</SelectItem>
                <SelectItem value="colheita">Colheitas</SelectItem>
                <SelectItem value="viveiro">Viveiro & Mudas</SelectItem>
                <SelectItem value="especie">Espécies</SelectItem>
                <SelectItem value="horta">Hortas & Viveiros</SelectItem>
                <SelectItem value="notificacao">Notificações / E-mail</SelectItem>
                <SelectItem value="usuario">Usuários</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Tabela */}
      <section className="rounded-xl border bg-card overflow-hidden">
        <Table>
          <TableHeader className="bg-surface-subtle/60">
            <TableRow>
              <TableHead>Data e hora</TableHead>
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
                    {formatDateTimeBr(a.dataHora)}
                  </TableCell>
                  <TableCell className="text-xs">
                    <div className="font-semibold text-foreground">{a.usuarioNome}</div>
                    <div className="text-muted-foreground">{PERFIL_LABEL[a.usuarioPerfil]}</div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-xs gap-1">
                      <ClipboardCheck className="size-3" aria-hidden="true" />
                      {ENTIDADE_LABEL[a.entidade]}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-sm text-foreground">{a.resumo}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </section>
    </div>
  );
}
