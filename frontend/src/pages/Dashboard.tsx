import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Calculator, FilePlus2, FileText, RefreshCw, TrendingUp, Users, Wallet } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { getDashboardStats } from "@/lib/dashboardApi";
import { formatCompanyCurrency } from "@/lib/companyApi";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import AppLayout from "@/components/AppLayout";
import { Button } from "@/components/ui/button";

type StatsCard = {
  title: string;
  value: string;
  icon: string;
};

type MonthlyPoint = {
  month: string;
  aprobados: number;
  rechazados: number;
  pendientes: number;
};

type RecentRequest = {
  id: number;
  cliente: string;
  monto: number;
  plazo: string;
  fecha: string;
  estado: string;
};

type DashboardPayload = {
  statsCards?: StatsCard[];
  loanRequestsData?: MonthlyPoint[];
  recentRequests?: RecentRequest[];
};

const iconMap = {
  Users: Users,
  FileText: FileText,
  DollarSign: Wallet,
  TrendingUp: TrendingUp,
} as const;

const statusClass = (status: string) => {
  if (status === "APROBADO" || status === "COMPLETADO") {
    return "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400";
  }
  if (status === "RECHAZADO") {
    return "bg-rose-500/15 text-rose-600 dark:text-rose-400";
  }
  return "bg-amber-500/15 text-amber-600 dark:text-amber-400";
};

const getInitials = (name: string) => {
  const parts = String(name || "CL").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "CL";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const Dashboard = () => {
  const { company, activeCompanyId } = useAuth();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<DashboardPayload>({});

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const dashboardData = await getDashboardStats();
      setData(dashboardData);
    } catch {
      toast({
        title: "Error",
        description: "No se pudieron cargar los datos del dashboard",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData, activeCompanyId]);

  const cards = useMemo(() => data.statsCards ?? [], [data.statsCards]);
  const monthlyData = useMemo(() => data.loanRequestsData ?? [], [data.loanRequestsData]);
  const recent = useMemo(() => data.recentRequests ?? [], [data.recentRequests]);
  const primaryCard = cards.find((c) => c.icon === "DollarSign") || cards[0];

  return (
    <AppLayout
      title="Inicio"
      subtitle={`Resumen de cartera y actividad comercial${company ? ` — ${company.nombre}` : ""}`}
    >
      <div className="space-y-6">
        {/* Hero Card limpio estilo Stripe/Notion */}
        <div className="osmo-hero rounded-3xl p-6 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-muted-foreground">
                {primaryCard?.title || "Resumen de cartera"}
              </p>
              <p className="mt-1.5 truncate text-3xl font-extrabold tracking-tight tabular-nums text-foreground sm:text-4xl">
                {loading ? "Cargando..." : primaryCard?.value || "—"}
              </p>
            </div>

            <Button
              type="button"
              size="sm"
              variant="outline"
              className="rounded-full border-border"
              onClick={loadData}
              disabled={loading}
            >
              <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              {loading ? "Actualizando..." : "Actualizar"}
            </Button>
          </div>

          {/* Acciones rápidas limpias */}
          <div className="mt-6 grid grid-cols-2 gap-2.5 sm:max-w-lg sm:grid-cols-4">
            <Link
              to="/simulator"
              className="flex flex-col items-center gap-1.5 rounded-2xl border border-border bg-muted/40 py-3 text-xs font-bold text-foreground transition hover:bg-muted"
            >
              <Calculator className="h-5 w-5" />
              <span>Simular</span>
            </Link>
            <Link
              to="/requests/new"
              className="flex flex-col items-center gap-1.5 rounded-2xl border border-border bg-muted/40 py-3 text-xs font-bold text-foreground transition hover:bg-muted"
            >
              <FilePlus2 className="h-5 w-5" />
              <span>Solicitar</span>
            </Link>
            <Link
              to="/requests"
              className="flex flex-col items-center gap-1.5 rounded-2xl border border-border bg-muted/40 py-3 text-xs font-bold text-foreground transition hover:bg-muted"
            >
              <FileText className="h-5 w-5" />
              <span>Bandeja</span>
            </Link>
            <Link
              to="/clients"
              className="flex flex-col items-center gap-1.5 rounded-2xl border border-border bg-muted/40 py-3 text-xs font-bold text-foreground transition hover:bg-muted"
            >
              <Users className="h-5 w-5" />
              <span>Clientes</span>
            </Link>
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map((card, idx) => {
            const Icon = iconMap[card.icon as keyof typeof iconMap] ?? FileText;
            return (
              <div key={`${card.title}-${idx}`} className="osmo-card p-5">
                <div className="mb-3 inline-flex rounded-2xl bg-primary/15 p-2.5 text-primary dark:text-foreground">
                  <Icon className="h-5 w-5" />
                </div>
                <p className="text-xs font-semibold text-muted-foreground">{card.title}</p>
                <p className="mt-1 truncate text-2xl font-extrabold tabular-nums text-foreground">
                  {card.value}
                </p>
              </div>
            );
          })}
        </div>

        {/* Gráfica de últimos 6 meses */}
        {monthlyData.length > 0 && (
          <div className="osmo-card p-5 sm:p-6">
            <h3 className="mb-4 text-base font-bold text-foreground">Solicitudes de los ultimos 6 meses</h3>
            <div className="h-64 w-full sm:h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      borderColor: "hsl(var(--border))",
                      borderRadius: "1rem",
                      color: "hsl(var(--foreground))",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="aprobados" name="Aprobados" fill="#10b981" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="pendientes" name="Pendientes" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="rechazados" name="Rechazados" fill="#f43f5e" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* Solicitudes recientes estilo movimientos Osmo */}
        <div className="osmo-card p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-foreground">Solicitudes recientes</h3>
            <Link to="/requests" className="text-xs font-bold text-primary hover:underline dark:text-emerald-400">
              Ver todas →
            </Link>
          </div>

          {!loading && recent.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Sin solicitudes recientes.</p>
          ) : (
            <div className="space-y-2.5">
              {recent.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-muted/40 p-3.5 transition hover:bg-muted/70"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-extrabold text-primary dark:text-foreground">
                      {getInitials(item.cliente)}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-foreground">{item.cliente}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {item.plazo} · {item.fecha}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-extrabold tabular-nums text-foreground">
                      {formatCompanyCurrency(item.monto, company)}
                    </p>
                    <span
                      className={`mt-1 inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${statusClass(
                        item.estado,
                      )}`}
                    >
                      {item.estado}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
};

export default Dashboard;
