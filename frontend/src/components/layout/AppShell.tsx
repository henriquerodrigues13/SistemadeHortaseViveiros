import { useState } from "react";
import { motion } from "motion/react";
import {
  Bell,
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  Home,
  Leaf,
  LogOut,
  MapPin,
  Menu,
  PackageCheck,
  Sprout,
  Users,
  Warehouse,
} from "lucide-react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { PERFIL_LABEL } from "@/domain/labels";
import { useAlertas, useHortas } from "@/services/api/hooks";
import { useSession } from "@/services/session";
import { cn } from "@/lib/utils";

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  adminOnly?: boolean;
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function AppShell() {
  const { user: currentUser, logout } = useSession();
  const { data: urgentAlerts = [] } = useAlertas();
  const { data: visibleHortas = [] } = useHortas();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  if (!currentUser) return null;

  const isResponsavel = currentUser.perfil === "responsavel";
  const atrasadosCount = urgentAlerts.filter((a) => a.urgencia === "atrasado").length;

  const operacaoItems: NavItem[] = [
    { to: "/", label: "Painel de Campo", icon: Home },
    { to: "/cronograma", label: "Cronograma & Regas", icon: CalendarDays },
    { to: "/plantios", label: "Plantios", icon: Sprout },
    { to: "/colheitas", label: "Colheitas", icon: PackageCheck },
    { to: "/alertas", label: "Alertas & E-mails", icon: Bell, badge: urgentAlerts.length },
  ];

  const catalogosItems: NavItem[] = [
    { to: "/viveiro", label: "Viveiro & Mudas", icon: Warehouse },
    { to: "/especies", label: "Catálogo de Espécies", icon: Leaf },
    { to: "/educacao", label: "Educação Ambiental", icon: BookOpen },
  ];

  const governancaItems: NavItem[] = [
    { to: "/hortas", label: "Hortas & Viveiros", icon: MapPin },
    ...(!isResponsavel
      ? [{ to: "/usuarios", label: "Usuários & LGPD", icon: Users }]
      : []),
    ...(!isResponsavel
      ? [{ to: "/auditoria", label: currentUser.perfil === "hoot" ? "Auditoria & Suporte" : "Auditoria", icon: ClipboardCheck }]
      : []),
  ];

  const allItems = [...operacaoItems, ...catalogosItems, ...governancaItems];
  const currentPage = allItems.find((item) =>
    item.to === "/" ? location.pathname === "/" : location.pathname.startsWith(item.to),
  );

  const mobileTabs = [
    { to: "/", label: "Painel", icon: Home },
    { to: "/cronograma", label: "Regas", icon: CalendarDays },
    { to: "/plantios", label: "Plantios", icon: Sprout },
    { to: "/alertas", label: "Alertas", icon: Bell },
  ];
  const activeMobileTabIdx = mobileTabs.findIndex((tab) =>
    tab.to === "/" ? location.pathname === "/" : location.pathname.startsWith(tab.to),
  );

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const renderNavSection = (
    title: string,
    items: NavItem[],
    railScope: "desktop" | "mobile",
    onNavigate?: () => void,
  ) => (
    <div className="flex flex-col gap-1">
      <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--rail-muted)]">
        {title}
      </div>
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === "/"}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                "relative flex items-center justify-between gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors min-h-10",
                isActive
                  ? "text-[var(--rail-foreground)]"
                  : "text-[var(--rail-muted)] hover:bg-[var(--rail-surface)]/55 hover:text-[var(--rail-foreground)]",
              )
            }
          >
            {({ isActive }) => (
              <>
                {isActive ? (
                  <motion.span
                    layoutId={`semeia-rail-active-${railScope}`}
                    transition={{ type: "spring", stiffness: 420, damping: 36, mass: 0.8 }}
                    className="absolute inset-0 rounded-lg bg-[var(--rail-surface)] ring-1 ring-[var(--rail-border)] shadow-xs"
                    aria-hidden="true"
                  />
                ) : null}
                <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={cn(
                      "size-4 shrink-0 transition-colors",
                      isActive ? "text-[var(--rail-accent)]" : "text-[var(--rail-muted)]",
                    )}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && item.badge > 0 ? (
                  <span
                    className={cn(
                      "relative z-10 inline-flex items-center justify-center rounded-full px-2 py-0.5 text-[11px] font-mono font-semibold tabular-nums",
                      atrasadosCount > 0
                        ? "bg-[var(--destructive)] text-white"
                        : "bg-[var(--rail-accent)] text-[var(--rail)]",
                    )}
                  >
                    {item.badge}
                  </span>
                ) : null}
              </>
            )}
          </NavLink>
        );
      })}
    </div>
  );

  const railBody = (railScope: "desktop" | "mobile", onNavigate?: () => void) => (
    <div className="flex min-h-full flex-col justify-between gap-6 bg-[var(--rail)] text-[var(--rail-foreground)] p-4">
      <div className="flex flex-col gap-6">
        <Link
          to="/"
          onClick={onNavigate}
          className="group flex items-center gap-3 px-1 py-1 rounded-lg focus-visible:outline-2 focus-visible:outline-[var(--rail-accent)]"
        >
          <div className="size-9 rounded-lg bg-[var(--rail-surface)] border border-[var(--rail-border)] flex items-center justify-center shrink-0">
            <Sprout
              className="size-5 text-[var(--rail-accent)] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-110"
              aria-hidden="true"
            />
          </div>
          <div className="flex flex-col min-w-0">
            <span className="font-display text-lg font-semibold leading-tight tracking-tight text-white">
              Semeia
            </span>
            <span className="text-[11px] text-[var(--rail-muted)] truncate">
              UFPA Cametá · Hortas & Viveiros
            </span>
          </div>
        </Link>

        <nav aria-label="Navegação principal" className="flex flex-col gap-5">
          {renderNavSection("Operação de Campo", operacaoItems, railScope, onNavigate)}
          {renderNavSection("Viveiro & Saberes", catalogosItems, railScope, onNavigate)}
          {renderNavSection("Unidades & Governança", governancaItems, railScope, onNavigate)}
        </nav>
      </div>

      <div className="pt-4 border-t border-[var(--rail-border)] flex flex-col gap-3">
        <div className="rounded-lg bg-[var(--rail-surface)] px-3 py-2.5 border border-[var(--rail-border)] flex items-center gap-2.5">
          <Avatar className="size-8 border border-[var(--rail-border)]">
            <AvatarFallback className="bg-primary text-primary-foreground text-xs font-semibold">
              {getInitials(currentUser.nome)}
            </AvatarFallback>
          </Avatar>
          <div className="flex flex-col min-w-0 flex-1">
            <span className="text-xs font-semibold text-white truncate">{currentUser.nome}</span>
            <span className="text-[11px] text-[var(--rail-accent)] truncate">
              {PERFIL_LABEL[currentUser.perfil]}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[var(--rail-muted)] hover:bg-[var(--rail-surface)] hover:text-white transition-colors"
        >
          <LogOut className="size-4" aria-hidden="true" />
          <span>Sair da conta</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background text-foreground flex">
      {/* Rail Desktop Fixo */}
      <aside className="hidden lg:block w-[252px] shrink-0 sticky top-0 h-screen overflow-y-auto bg-[var(--rail)] text-[var(--rail-foreground)] border-r border-[var(--rail-border)] rail-scroll">
        {railBody("desktop")}
      </aside>

      {/* Drawer Mobile */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-[272px] p-0 overflow-y-auto border-r border-[var(--rail-border)] bg-[var(--rail)] text-[var(--rail-foreground)] rail-scroll">
          <SheetHeader className="sr-only">
            <SheetTitle>Menu de navegação Semeia</SheetTitle>
          </SheetHeader>
          {railBody("mobile", () => setMobileOpen(false))}
        </SheetContent>
      </Sheet>

      {/* Conteúdo Principal */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-14 bg-card/95 backdrop-blur-xs border-b border-border px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              className="lg:hidden shrink-0"
              onClick={() => setMobileOpen(true)}
              aria-label="Abrir menu lateral"
            >
              <Menu />
            </Button>
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-display text-base font-semibold text-foreground truncate">
                {currentPage?.label ?? "Semeia"}
              </span>
              <span className="hidden sm:inline-block text-muted-foreground/50">/</span>
              <span className="hidden sm:inline-block text-xs text-muted-foreground truncate">
                {visibleHortas.length} unidade(s) ativa(s) no escopo
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button asChild variant="outline" size="sm" className="relative">
              <Link to="/alertas">
                <Bell data-icon="inline-start" />
                <span className="hidden sm:inline">Alertas</span>
                {urgentAlerts.length > 0 ? (
                  <Badge
                    variant={atrasadosCount > 0 ? "destructive" : "secondary"}
                    className="ml-1 px-1.5 py-0 text-[11px] font-mono tabular-nums"
                  >
                    {urgentAlerts.length}
                  </Badge>
                ) : null}
              </Link>
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="gap-2 px-2">
                  <Avatar className="size-7">
                    <AvatarFallback className="bg-primary text-primary-foreground text-[11px] font-semibold">
                      {getInitials(currentUser.nome)}
                    </AvatarFallback>
                  </Avatar>
                  <span className="hidden md:inline text-sm font-medium max-w-[140px] truncate">
                    {currentUser.nome.split(" ")[0]}
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>
                  <div className="flex flex-col gap-0.5">
                    <span className="font-semibold text-foreground">{currentUser.nome}</span>
                    <span className="text-xs font-normal text-muted-foreground">
                      {PERFIL_LABEL[currentUser.perfil]}
                    </span>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem asChild>
                    <Link to="/especies">Catálogo de Espécies</Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/educacao">Educação Ambiental</Link>
                  </DropdownMenuItem>
                  {!isResponsavel ? (
                    <DropdownMenuItem asChild>
                      <Link to="/usuarios">Usuários & Responsáveis</Link>
                    </DropdownMenuItem>
                  ) : null}
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleLogout} className="text-destructive focus:text-destructive">
                  <LogOut className="size-4 mr-2" />
                  Sair
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Navegação rápida mobile logo abaixo do cabeçalho (>= 360 px, RNF07) */}
        <nav
          aria-label="Ações rápidas de campo"
          className="lg:hidden bg-card border-b border-border px-3 py-1.5"
        >
          <div className="relative grid grid-cols-4">
            {activeMobileTabIdx >= 0 ? (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 w-1/4 px-0.5 transition-transform duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none"
                style={{ transform: `translateX(${activeMobileTabIdx * 100}%)` }}
              >
                <span className="block h-full w-full rounded-md bg-primary/10" />
              </span>
            ) : null}
            {mobileTabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <NavLink
                  key={tab.to}
                  to={tab.to}
                  end={tab.to === "/"}
                  className={({ isActive }) =>
                    cn(
                      "relative z-10 flex items-center justify-center gap-1.5 rounded-md py-2 px-1 text-xs font-medium min-h-11 transition-colors",
                      isActive
                        ? "text-primary font-semibold"
                        : "text-muted-foreground hover:text-foreground",
                    )
                  }
                >
                  <Icon className="size-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{tab.label}</span>
                </NavLink>
              );
            })}
          </div>
        </nav>

        <main className="flex-1 w-full max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 pb-10">
          <div key={location.pathname} className="semeia-stage-in">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
