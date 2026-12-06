import { useEffect, useState } from "react";
import { Bug, Clock, Droplets, Leaf, Sprout, Sun } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { AGUA_LABEL, LUZ_LABEL, TIPO_ESPECIE_LABEL } from "@/domain/labels";
import type { Especie } from "@/domain/types";

interface EspecieDetailSheetProps {
  especie: Especie | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** RF25: Ficha Botânica de Herbário com dicas de cultivo e educação ambiental. */
export function EspecieDetailSheet({ especie, open, onOpenChange }: EspecieDetailSheetProps) {
  const [lastEspecie, setLastEspecie] = useState<Especie | null>(especie);

  useEffect(() => {
    if (especie) {
      setLastEspecie(especie);
    }
  }, [especie]);

  const shown = especie ?? lastEspecie;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-xl p-0 flex flex-col">
        <SheetHeader className="p-5 pb-3 border-b">
          <div className="flex items-center gap-2 flex-wrap">
            {shown ? (
              <Badge variant="outline" className="font-mono text-xs">
                {shown.codigo}
              </Badge>
            ) : null}
            {shown ? (
              <Badge variant="secondary">{TIPO_ESPECIE_LABEL[shown.tipo]}</Badge>
            ) : null}
          </div>
          <SheetTitle className="font-display text-2xl font-semibold text-foreground">
            {shown?.nomePopular ?? "Ficha Botânica"}
          </SheetTitle>
          <SheetDescription className="italic text-sm">
            {shown?.nomeCientifico ?? ""}
          </SheetDescription>
        </SheetHeader>

        {shown ? (
          <ScrollArea className="flex-1 min-h-0">
            <div className="p-5 flex flex-col gap-5">
              <div className="rounded-xl overflow-hidden border bg-surface-subtle">
                <img
                  src={shown.imagemUrl}
                  alt={shown.nomePopular}
                  className="w-full h-52 object-cover"
                />
              </div>

              {/* Barra de telemetria botânica */}
              <div className="grid grid-cols-3 gap-2 rounded-lg border bg-surface-subtle/60 p-3 text-xs">
                <div className="flex flex-col gap-0.5">
                  <span className="text-muted-foreground flex items-center gap-1">
                    <Clock className="size-3.5" aria-hidden="true" />
                    Ciclo médio
                  </span>
                  <strong className="font-mono text-sm text-foreground">
                    {shown.cicloDias} dias
                  </strong>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-muted-foreground flex items-center gap-1">
                    <Droplets className="size-3.5 text-[var(--water)]" aria-hidden="true" />
                    Água
                  </span>
                  <strong className="text-sm text-foreground">
                    {AGUA_LABEL[shown.necessidadeAgua]}
                  </strong>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-muted-foreground flex items-center gap-1">
                    <Sun className="size-3.5 text-[var(--harvest)]" aria-hidden="true" />
                    Luminosidade
                  </span>
                  <strong className="text-sm text-foreground">
                    {LUZ_LABEL[shown.necessidadeLuz]}
                  </strong>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <h3 className="font-display text-base font-semibold text-foreground">
                  Perfil da espécie
                </h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {shown.conteudoEducativo.resumo}
                </p>
              </div>

              <Separator />

              <div className="flex flex-col gap-4 text-sm">
                <div className="flex flex-col gap-1">
                  <span className="font-semibold text-foreground flex items-center gap-1.5">
                    <Sprout className="size-4 text-primary" aria-hidden="true" />
                    Preparo do solo e substrato
                  </span>
                  <p className="text-muted-foreground leading-relaxed">
                    {shown.conteudoEducativo.preparoSolo}
                  </p>
                </div>

                <div className="flex flex-col gap-1">
                  <span className="font-semibold text-foreground flex items-center gap-1.5">
                    <Droplets className="size-4 text-[var(--water)]" aria-hidden="true" />
                    Manejo de irrigação
                  </span>
                  <p className="text-muted-foreground leading-relaxed">
                    {shown.conteudoEducativo.dicasRega}
                  </p>
                </div>

                <div className="flex flex-col gap-1">
                  <span className="font-semibold text-foreground flex items-center gap-1.5">
                    <Bug className="size-4 text-[var(--harvest)]" aria-hidden="true" />
                    Controle agroecológico de pragas
                  </span>
                  <p className="text-muted-foreground leading-relaxed">
                    {shown.conteudoEducativo.pragasComuns}
                  </p>
                </div>

                <div className="flex flex-col gap-1">
                  <span className="font-semibold text-foreground flex items-center gap-1.5">
                    <Leaf className="size-4 text-primary" aria-hidden="true" />
                    Ponto ideal de colheita
                  </span>
                  <p className="text-muted-foreground leading-relaxed">
                    {shown.conteudoEducativo.colheitaPontoIdeal}
                  </p>
                </div>

                {shown.conteudoEducativo.consorcio.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    <span className="font-semibold text-foreground">
                      Plantas companheiras (consórcio)
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {shown.conteudoEducativo.consorcio.map((c) => (
                        <Badge key={c} variant="secondary">
                          {c}
                        </Badge>
                      ))}
                    </div>
                  </div>
                ) : null}

                <div className="rounded-lg border bg-[var(--success-soft)] border-[var(--success-border)] p-3.5 flex flex-col gap-1">
                  <span className="text-xs font-semibold text-[var(--success)]">
                    Educação Ambiental · Comunidade
                  </span>
                  <p className="text-xs text-foreground leading-relaxed">
                    {shown.conteudoEducativo.importanciaAmbiental}
                  </p>
                </div>
              </div>
            </div>
          </ScrollArea>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
