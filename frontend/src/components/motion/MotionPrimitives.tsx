import { useEffect, useState, type ReactNode } from "react";
import { animate, motion, useMotionValue, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

/** Curva exponencial de desaceleração natural usada nas transições do Semeia. */
export const EXPO_OUT = [0.16, 1, 0.3, 1] as const;

export function usePrefersReducedMotion(): boolean {
  return Boolean(useReducedMotion());
}

interface AnimatedNumberProps {
  value: number;
  decimals?: number;
  suffix?: string;
  className?: string;
}

/** Contador numérico suave em tabular-nums; respeita prefers-reduced-motion. */
export function AnimatedNumber({
  value,
  decimals = 0,
  suffix = "",
  className,
}: AnimatedNumberProps) {
  const reduced = usePrefersReducedMotion();
  const motionVal = useMotionValue(value);
  const [display, setDisplay] = useState<string>(() =>
    decimals > 0 ? value.toFixed(decimals) : String(Math.round(value)),
  );

  useEffect(() => {
    if (reduced) {
      setDisplay(decimals > 0 ? value.toFixed(decimals) : String(Math.round(value)));
      return;
    }

    const from = motionVal.get();
    if (from === value) {
      motionVal.set(decimals > 0 ? Number((value * 0.75).toFixed(decimals)) : Math.round(value * 0.75));
    }

    const controls = animate(motionVal, value, {
      duration: 0.38,
      ease: EXPO_OUT,
      onUpdate: (latest) => {
        setDisplay(decimals > 0 ? latest.toFixed(decimals) : String(Math.round(latest)));
      },
    });

    return () => controls.stop();
  }, [value, decimals, reduced, motionVal]);

  return (
    <span className={cn("tabular-nums", className)}>
      {display}
      {suffix}
    </span>
  );
}

interface MotionSectionProps {
  children: ReactNode;
  className?: string;
  delay?: number;
}

/** Revelação contida para blocos operacionais sem deslocar o conteúdo vizinho. */
export function MotionReveal({ children, className, delay = 0 }: MotionSectionProps) {
  const reduced = usePrefersReducedMotion();
  return (
    <motion.div
      initial={reduced ? { opacity: 1 } : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: Math.min(delay, 0.22), ease: EXPO_OUT }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface OperationalRowProps {
  children: ReactNode;
  className?: string;
}

/**
 * Linha operacional animada sem sobreposição visual:
 * colapsa altura e opacidade em uníssono mantendo linhas vizinhas alinhadas;
 * em prefers-reduced-motion, mantém apenas transição discreta de opacidade.
 */
export function OperationalRow({ children, className }: OperationalRowProps) {
  const reduced = usePrefersReducedMotion();
  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, height: 0 }}
      animate={
        reduced
          ? { opacity: 1 }
          : {
              opacity: 1,
              height: "auto",
              transition: { duration: 0.24, ease: EXPO_OUT },
            }
      }
      exit={
        reduced
          ? { opacity: 0, transition: { duration: 0.14 } }
          : {
              opacity: 0,
              height: 0,
              transition: { duration: 0.22, ease: EXPO_OUT },
            }
      }
      style={{ overflow: "hidden" }}
    >
      <div className={className}>{children}</div>
    </motion.div>
  );
}
