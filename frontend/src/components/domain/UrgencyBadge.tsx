import { AlertTriangle, CalendarClock, Clock3 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { AlertaOperacional } from "@/domain/types";

interface UrgencyBadgeProps {
  urgencia: AlertaOperacional["urgencia"];
  texto: string;
  className?: string;
}

/** RNF10: Indica urgência sempre com cor, ícone e texto explícito juntos. */
export function UrgencyBadge({ urgencia, texto, className }: UrgencyBadgeProps) {
  if (urgencia === "atrasado") {
    return (
      <Badge
        variant="outline"
        className={cn(
          "gap-1.5 border-[var(--destructive-border)] bg-[var(--destructive-soft)] text-[var(--destructive)] font-semibold",
          className,
        )}
      >
        <span className="semeia-overdue-dot size-1.5 rounded-full bg-[var(--destructive)] shrink-0" aria-hidden="true" />
        <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
        <span>{texto}</span>
      </Badge>
    );
  }

  if (urgencia === "hoje") {
    return (
      <Badge
        variant="outline"
        className={cn(
          "gap-1.5 border-[var(--harvest-border)] bg-[var(--harvest-soft)] text-[var(--harvest)] font-semibold",
          className,
        )}
      >
        <Clock3 className="size-3.5 shrink-0" aria-hidden="true" />
        <span>{texto}</span>
      </Badge>
    );
  }

  return (
    <Badge
      variant="outline"
      className={cn(
        "gap-1.5 border-[var(--water-border)] bg-[var(--water-soft)] text-[var(--water)] font-semibold",
        className,
      )}
    >
      <CalendarClock className="size-3.5 shrink-0" aria-hidden="true" />
      <span>{texto}</span>
    </Badge>
  );
}
