import { useState, type ReactNode } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Banknote,
  Building2,
  Calculator,
  FilePlus2,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  ReceiptText,
  Settings,
  Shield,
  Users,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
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

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
    isActive
      ? "bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-md"
      : "text-gray-600 hover:bg-cyan-50 hover:text-cyan-700"
  }`;

const SidebarContent = ({ onNavigate }: { onNavigate?: () => void }) => {
  const { logout, user, company, companies, activeCompanyId, companyParameters, selectCompany } = useAuth();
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
      <div className="mb-4 rounded-2xl border border-cyan-100 bg-gradient-to-r from-cyan-50 to-blue-50 p-4">
        <div className="mb-2 inline-flex rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 p-2.5 shadow-md">
          <Banknote className="h-5 w-5 text-white" />
        </div>
        <p className="truncate text-lg font-bold text-gray-900">
          <span className="bg-gradient-to-r from-cyan-600 to-blue-600 bg-clip-text text-transparent">
            {company?.nombre || "Credia"}
          </span>
        </p>
        <p className="truncate text-xs text-gray-500">
          {company?.razon_social || "Sistema de Simulacion Crediticia"}
        </p>
      </div>

      {isSuperAdmin && companies.length > 0 ? (
        <div className="mb-4 rounded-2xl border border-blue-100 bg-blue-50/60 p-3 shadow-sm">
          <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-blue-700">
            <Building2 className="h-3.5 w-3.5" />
            <span>Empresa activa</span>
          </div>
          <Select
            value={activeCompanyId ? String(activeCompanyId) : ""}
            onValueChange={handleCompanySwitch}
          >
            <SelectTrigger className="h-9 bg-white text-xs">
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
      ) : company ? (
        <div className="mb-4 rounded-2xl border border-blue-100 bg-blue-50/50 px-4 py-3 shadow-sm">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-700">
            Empresa
          </p>
          <p className="mt-0.5 truncate text-sm font-semibold text-gray-900">
            {company.nombre}
          </p>
        </div>
      ) : null}

      <div className="mb-4 rounded-2xl border border-gray-200 bg-white p-3.5 shadow-sm">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-cyan-600">
          Usuario Conectado
        </p>
        <p className="mt-1.5 truncate text-sm font-semibold text-gray-900">
          {user?.full_name || user?.username || user?.email || "Sin usuario"}
        </p>
        <p className="mt-0.5 truncate text-xs text-gray-500">
          Usuario: {user?.username || "-"}
        </p>
        <p className="mt-0.5 text-xs text-gray-500">
          Rol: {user?.role || "-"}
        </p>
      </div>

      {exchangeRate > 0 && (
        <div className="mb-4 rounded-2xl border border-emerald-100 bg-gradient-to-r from-emerald-50 to-lime-50 p-3.5 shadow-sm">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-emerald-700">
            Tipo de Cambio ({currencyCode})
          </p>
          <p className="mt-1.5 text-base font-bold text-gray-900">
            1 USD = {exchangeRate.toFixed(4)} {currencyCode}
          </p>
          <p className="mt-0.5 text-xs text-gray-600">
            Configurado en tabla de parametros
          </p>
        </div>
      )}

      <nav className="space-y-1.5">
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

      <div className="mt-auto border-t border-gray-200 pt-4">
        <Button
          variant="outline"
          className="w-full border-gray-300 text-gray-700 hover:bg-gray-50"
          onClick={handleLogout}
        >
          <LogOut className="mr-2 h-4 w-4" />
          Cerrar sesion
        </Button>
      </div>
    </div>
  );
};

const AppLayout = ({ title, subtitle, children }: AppLayoutProps) => {
  const navigate = useNavigate();
  const { company } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
      return;
    }
    navigate("/dashboard");
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-blue-50">
      <div className="mx-auto flex min-h-screen max-w-[1440px] gap-4 p-3 sm:p-4 lg:gap-6 lg:p-6">
        <aside className="hidden w-72 shrink-0 rounded-2xl border border-gray-200 bg-white p-4 shadow-xl lg:block">
          <SidebarContent />
        </aside>

        <div className="flex min-w-0 flex-1 flex-col rounded-2xl border border-gray-200 bg-white shadow-xl">
          <header className="border-b border-gray-100 bg-gradient-to-r from-gray-50 to-blue-50 px-4 py-4 sm:px-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-600">
                  {company?.nombre || "Credia"}
                </p>
                <h1 className="truncate text-xl font-bold text-gray-900 sm:text-2xl lg:text-3xl">
                  {title}
                </h1>
                {subtitle && <p className="mt-1 text-xs text-gray-600 sm:text-sm">{subtitle}</p>}
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
                  <SheetTrigger asChild>
                    <Button variant="outline" size="icon" className="lg:hidden" aria-label="Abrir menu">
                      <Menu className="h-4 w-4" />
                    </Button>
                  </SheetTrigger>
                  <SheetContent side="left" className="w-[85vw] max-w-xs overflow-y-auto p-4">
                    <SidebarContent onNavigate={() => setMobileMenuOpen(false)} />
                  </SheetContent>
                </Sheet>

                <Button
                  variant="outline"
                  size="sm"
                  className="border-gray-300 text-gray-700 hover:bg-gray-50 sm:size-default"
                  onClick={handleBack}
                >
                  <ArrowLeft className="h-4 w-4 sm:mr-2" />
                  <span className="hidden sm:inline">Atras</span>
                </Button>

                <Button
                  asChild
                  variant="ghost"
                  className="hidden text-cyan-700 hover:bg-cyan-50 hover:text-cyan-800 sm:inline-flex"
                >
                  <Link to="/dashboard">Inicio</Link>
                </Button>
              </div>
            </div>
          </header>

          <main className="flex-1 p-3 sm:p-5 lg:p-6">{children}</main>
        </div>
      </div>
    </div>
  );
};

export default AppLayout;
