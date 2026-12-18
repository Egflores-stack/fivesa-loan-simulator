import { useState, type ReactNode } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Building2,
  Calculator,
  FilePlus2,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Plus,
  ReceiptText,
  Settings,
  Shield,
  Sun,
  Users,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useTheme } from "@/hooks/useTheme";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { toast } from "@/hooks/use-toast";

type AppLayoutProps = {
  title: string;
  subtitle?: string;
  children: ReactNode;
};

const navItems = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/clients", label: "Perfil de Cliente", icon: Users },
  { to: "/simulator", label: "Simulador", icon: Calculator },
  { to: "/requests/new", label: "Nueva Solicitud", icon: FilePlus2 },
  { to: "/requests", label: "Bandeja de Solicitudes", icon: FileText, end: true },
  { to: "/reports", label: "Reporteria", icon: ReceiptText },
  { to: "/config", label: "Configuracion", icon: Settings },
];

const mobileQuickTabs = [
  { to: "/dashboard", label: "Inicio", icon: LayoutDashboard },
  { to: "/simulator", label: "Simular", icon: Calculator },
  { to: "/requests/new", label: "Solicitud", icon: FilePlus2 },
  { to: "/requests", label: "Bandeja", icon: FileText, end: true },
];

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition ${
    isActive
      ? "bg-primary/15 text-primary dark:text-[#A78BFA]"
      : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
  }`;

const getInitials = (name?: string | null) => {
  const parts = String(name || "CR").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "CR";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const SidebarContent = ({ onNavigate }: { onNavigate?: () => void }) => {
  const { logout, user, company, companies, activeCompanyId, companyParameters, selectCompany } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const canAuthorize = user?.role === "Administrador" || user?.role === "Supervisor";
  const isSuperAdmin = Boolean(user?.is_super_admin);

  const visibleNavItems = canAuthorize
    ? [
        ...navItems.slice(0, 5),
        { to: "/authorizations", label: "Autorizaciones", icon: Shield },
        { to: "/risk", label: "Riesgo de Cartera", icon: Shield },
        ...navItems.slice(5),
      ]
    : navItems;

  const exchangeRate = Number(companyParameters?.tipoCambioOficial || company?.tipo_cambio || 0);
  const currencyCode = company?.moneda_codigo || "NIO";

  const handleLogout = async () => {
    await logout();
    onNavigate?.();
    navigate("/login", { replace: true });
  };

  const handleCompanySwitch = async (value: string) => {
    const nextId = Number(value);
    if (!Number.isInteger(nextId) || nextId <= 0 || nextId === activeCompanyId) return;
    await selectCompany(nextId);
    toast({
      title: "Empresa cambiada",
      description: "Se actualizaron los datos para la empresa seleccionada.",
    });
    onNavigate?.();
  };

  return (
    <div className="flex h-full flex-col">
      {/* Brand */}
      <div className="mb-6 flex items-center gap-3 px-1">
        <div className="osmo-glow flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-primary text-base font-extrabold text-primary-foreground">
          {(company?.nombre || "C").slice(0, 1).toUpperCase()}
        </div>
        <div className="min-w-0">
          <p className="truncate text-base font-extrabold tracking-tight text-foreground">
            {company?.nombre || "Credia"}
          </p>
          <p className="truncate text-[11px] font-medium text-muted-foreground">
            {company?.razon_social || "Core Crediticio"}
          </p>
        </div>
      </div>

      {/* Empresa activa (Super Admin) */}
      {isSuperAdmin && companies.length > 0 && (
        <div className="mb-4 rounded-2xl border border-border bg-muted/40 p-3">
          <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            <Building2 className="h-3.5 w-3.5 text-primary" />
            <span>Empresa activa</span>
          </div>
          <Select
            value={activeCompanyId ? String(activeCompanyId) : ""}
            onValueChange={handleCompanySwitch}
          >
            <SelectTrigger className="h-9 rounded-xl border-border bg-card text-xs font-semibold">
              <SelectValue placeholder="Seleccionar empresa" />
            </SelectTrigger>
            <SelectContent>
              {companies.map((item) => (
                <SelectItem key={item.id} value={String(item.id)}>
                  {item.codigo} - {item.nombre}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {/* Tipo de cambio */}
      {exchangeRate > 0 && (
        <div className="mb-5 rounded-2xl border border-border bg-muted/40 p-3.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium text-muted-foreground">Tipo de cambio</span>
            <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-bold text-primary dark:text-[#A78BFA]">
              {currencyCode}
            </span>
          </div>
          <p className="mt-1 text-sm font-bold tabular-nums text-foreground">
            1 USD = {exchangeRate.toFixed(4)} {currencyCode}
          </p>
        </div>
      )}

      {/* Navigation */}
      <nav className="flex-1 space-y-1 overflow-y-auto pr-1">
        {visibleNavItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={Boolean((item as { end?: boolean }).end)}
            className={navLinkClass}
            onClick={onNavigate}
          >
            <item.icon className="h-4 w-4 shrink-0" />
            <span className="truncate">{item.label}</span>
          </NavLink>
        ))}
      </nav>

      {/* Footer: Theme toggle + User + Logout */}
      <div className="mt-4 space-y-3 border-t border-border pt-4">
        <button
          type="button"
          onClick={toggleTheme}
          className="flex w-full items-center justify-between rounded-2xl border border-border bg-muted/40 px-3.5 py-2.5 text-xs font-semibold text-foreground transition hover:bg-muted/80"
        >
          <span className="flex items-center gap-2">
            {theme === "dark" ? <Moon className="h-4 w-4 text-primary" /> : <Sun className="h-4 w-4 text-amber-500" />}
            {theme === "dark" ? "Modo Osmo Dark" : "Modo Osmo Light"}
          </span>
          <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-bold text-primary dark:text-[#A78BFA]">
            Cambiar
          </span>
        </button>

        <div className="flex items-center gap-3 rounded-2xl border border-border bg-muted/40 p-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
            {getInitials(user?.full_name || user?.username)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-bold text-foreground">
              {user?.full_name || user?.username || user?.email || "Usuario"}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">
              {user?.role || "-"} · {user?.username || "-"}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8 shrink-0 rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            onClick={handleLogout}
            title="Cerrar sesion"
            aria-label="Cerrar sesion"
          >
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
};

const AppLayout = ({ title, subtitle, children }: AppLayoutProps) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { company } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
      return;
    }
    navigate("/dashboard");
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto flex min-h-screen max-w-[1520px]">
        {/* Desktop Sidebar */}
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-border bg-sidebar p-5 lg:block">
          <SidebarContent />
        </aside>

        {/* Main Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 border-b border-border bg-background/85 px-4 py-3.5 backdrop-blur-md sm:px-7">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
                  <SheetTrigger asChild>
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-9 w-9 shrink-0 rounded-full border-border lg:hidden"
                      aria-label="Abrir menu"
                    >
                      <Menu className="h-4 w-4" />
                    </Button>
                  </SheetTrigger>
                  <SheetContent side="left" className="w-[85vw] max-w-xs overflow-y-auto border-border bg-sidebar p-5">
                    <SidebarContent onNavigate={() => setMobileMenuOpen(false)} />
                  </SheetContent>
                </Sheet>

                <div className="min-w-0">
                  <p className="truncate text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                    {company?.nombre || "Credia"}
                  </p>
                  <h1 className="truncate text-lg font-extrabold tracking-tight text-foreground sm:text-2xl">
                    {title}
                  </h1>
                  {subtitle && (
                    <p className="hidden truncate text-xs text-muted-foreground sm:block">{subtitle}</p>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-9 w-9 rounded-full border-border lg:hidden"
                  onClick={toggleTheme}
                  aria-label="Cambiar tema"
                >
                  {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="hidden rounded-full border-border sm:inline-flex"
                  onClick={handleBack}
                >
                  <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                  Atras
                </Button>

                {location.pathname !== "/requests/new" && (
                  <Button
                    asChild
                    size="sm"
                    className="osmo-glow rounded-full bg-primary px-4 font-bold text-primary-foreground hover:bg-primary/90"
                  >
                    <Link to="/requests/new">
                      <Plus className="mr-1 h-4 w-4" />
                      <span className="hidden sm:inline">Nueva Solicitud</span>
                      <span className="sm:hidden">Nueva</span>
                    </Link>
                  </Button>
                )}
              </div>
            </div>
          </header>

          <main className="min-w-0 flex-1 px-4 py-5 pb-24 sm:px-7 sm:py-6 lg:pb-8">
            {children}
          </main>

          {/* Mobile Native Bottom Tab Bar */}
          <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 px-2 py-1.5 backdrop-blur-md lg:hidden">
            <div className="mx-auto grid max-w-md grid-cols-4 gap-1">
              {mobileQuickTabs.map((tab) => (
                <NavLink
                  key={tab.to}
                  to={tab.to}
                  end={Boolean(tab.end)}
                  className={({ isActive }) =>
                    `flex flex-col items-center gap-1 rounded-2xl py-1.5 text-[11px] font-semibold transition ${
                      isActive ? "text-primary dark:text-[#A78BFA]" : "text-muted-foreground"
                    }`
                  }
                >
                  <tab.icon className="h-5 w-5" />
                  <span className="truncate">{tab.label}</span>
                </NavLink>
              ))}
            </div>
          </nav>
        </div>
      </div>
    </div>
  );
};

export default AppLayout;
