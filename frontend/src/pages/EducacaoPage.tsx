import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { BookOpen, Droplets, Leaf, Search, Sprout } from "lucide-react";
import { EspecieDetailSheet } from "@/components/domain/EspecieDetailSheet";
import { EXPO_OUT, usePrefersReducedMotion } from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AGUA_LABEL, LUZ_LABEL, TIPO_ESPECIE_LABEL } from "@/domain/labels";
import { normalizeText } from "@/domain/format";
import type { Especie } from "@/domain/types";
import { useEspecies } from "@/services/api/hooks";

const GUIAS_PRATICOS = [
  {
    titulo: "Compostagem comunitária com resíduos orgânicos",
    resumo:
      "Misture 2 partes de folhas secas ou serragem para 1 parte de restos vegetais frescos, mantendo umidade de esponja espremida e revolvimento semanal.",
    tag: "Solo vivo",
  },
  {
    titulo: "Irrigação consciente no clima amazônico",
    resumo:
      "Regar antes das 8h ou após as 17h reduz em até 40% a perda por evaporação e evita queimadura foliar sob sol pleno.",
    tag: "Uso da água",
  },
  {
    titulo: "Consórcio agroecológico e controle natural",
    resumo:
      "Intercalar manjericão, cravo-de-defunto e cheiro-verde nas bordas dos canteiros atrai abelhas nativas e reduz pragas sem uso de venenos.",
    tag: "Biodiversidade",
  },
];

export function EducacaoPage() {
  // Só espécies ativas: a API lista por padrão apenas as ativas.
  const { data: especiesApi = [] } = useEspecies();
  const [busca, setBusca] = useState("");
  const [selecionada, setSelecionada] = useState<Especie | null>(null);
  const reducedMotion = usePrefersReducedMotion();

  const especies = useMemo(() => searchSpecies(especiesApi, busca), [especiesApi, busca]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-foreground">
            Educação Ambiental e Fichas de Cultivo
          </h1>
          <p className="text-sm text-muted-foreground">
            Material educativo organizado por espécie para estudantes, voluntários e moradores da comunidade.
          </p>
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <Input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Consultar espécie ou cultivo..."
            aria-label="Pesquisar material educativo por espécie"
            className="pl-9 bg-card"
          />
        </div>
      </div>

      {/* Práticas Agroecológicas */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {GUIAS_PRATICOS.map((g, idx) => (
          <motion.div
            key={g.titulo}
            initial={reducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: reducedMotion ? 0 : idx * 0.05, ease: EXPO_OUT }}
            className="rounded-xl border bg-card p-5 flex flex-col gap-2.5"
          >
            <div className="flex items-center justify-between">
              <Badge variant="secondary">{g.tag}</Badge>
              <Sprout className="size-4 text-primary" aria-hidden="true" />
            </div>
            <h2 className="font-display text-base font-semibold text-foreground">{g.titulo}</h2>
            <p className="text-sm text-muted-foreground leading-relaxed">{g.resumo}</p>
          </motion.div>
        ))}
      </section>

      {/* Herbário Educativo */}
      <section className="flex flex-col gap-4">
        <h2 className="font-display text-xl font-semibold text-foreground">
          Guias completos por espécie ({especies.length})
        </h2>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {especies.map((esp, idx) => (
            <motion.article
              key={esp.id}
              layout
              initial={reducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.28,
                delay: reducedMotion ? 0 : Math.min(idx * 0.04, 0.22),
                ease: EXPO_OUT,
              }}
              className="rounded-xl border bg-card overflow-hidden grid grid-cols-1 sm:grid-cols-12 transition-colors duration-200 hover:border-primary/35"
            >
              <div className="group/photo sm:col-span-4 h-44 sm:h-auto bg-surface-subtle overflow-hidden">
                <img
                  src={esp.imagemUrl}
                  alt={esp.nomePopular}
                  className="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/photo:scale-[1.03] motion-reduce:group-hover/photo:scale-100"
                />
              </div>
              <div className="sm:col-span-8 p-4 sm:p-5 flex flex-col justify-between gap-3">
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-lg font-semibold text-foreground">
                      {esp.nomePopular}
                    </h3>
                    <Badge variant="outline">{TIPO_ESPECIE_LABEL[esp.tipo]}</Badge>
                  </div>
                  <p className="text-xs italic text-muted-foreground">{esp.nomeCientifico}</p>
                  <p className="text-sm text-muted-foreground line-clamp-2 mt-1">
                    {esp.conteudoEducativo.resumo}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t">
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Droplets className="size-3.5 text-[var(--water)]" aria-hidden="true" />
                      {AGUA_LABEL[esp.necessidadeAgua]}
                    </span>
                    <span className="flex items-center gap-1">
                      <Leaf className="size-3.5 text-primary" aria-hidden="true" />
                      {LUZ_LABEL[esp.necessidadeLuz]}
                    </span>
                  </div>

                  <Button type="button" size="sm" onClick={() => setSelecionada(esp)}>
                    <BookOpen data-icon="inline-start" />
                    Abrir guia completo
                  </Button>
                </div>
              </div>
            </motion.article>
          ))}
        </div>
      </section>

      <EspecieDetailSheet
        especie={selecionada}
        open={!!selecionada}
        onOpenChange={(o) => !o && setSelecionada(null)}
      />
    </div>
  );
}

/** Busca instantânea de espécies por nome popular ou científico, ignorando acentos e caixa. */
function searchSpecies(especies: Especie[], termo: string): Especie[] {
  const q = normalizeText(termo);
  if (!q) return especies;
  return especies.filter(
    (e) =>
      e.nomeNormalizado.includes(q) ||
      normalizeText(e.nomeCientifico).includes(q) ||
      normalizeText(e.codigo).includes(q),
  );
}
