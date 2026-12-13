import AppLayout from "@/components/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/hooks/useAuth";
import { formatCompanyCurrency, getActiveCompanyHeader } from "@/lib/companyApi";
import { getStoredToken } from "@/lib/postgresAuth";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, CheckCircle, TrendingDown } from "lucide-react";

type PortfolioHealthItem = {
  estado: string;
  cantidad: number;
  monto_total: number;
};

type RiskyClient = {
  id: number;
  full_name: string;
  loan_id: number;
  loan_code?: string;
  monto_solicitado: number;
  dpd: number;
};

type RiskResponse = {
  portfolioHealth?: PortfolioHealthItem[];
  projectedMora?: {
    monto_proyectado_30_dias?: number;
    cuotas_proyectadas?: number;
  };
  riskyClients?: RiskyClient[];
};

const API_BASE_URL = (import.meta.env.VITE_API_URL || "/api").replace(/\/+$/, "");

const RiskDashboard = () => {
  const { company, activeCompanyId } = useAuth();
  const fmt = (value: number) => formatCompanyCurrency(value, company);

  const { data: riskData, isLoading, isError } = useQuery<RiskResponse>({
    queryKey: ["risk-metrics", activeCompanyId],
    queryFn: async () => {
      const response = await fetch(`${API_BASE_URL}/dashboard/risk`, {
        headers: {
          Authorization: `Bearer ${getStoredToken() || ""}`,
          ...getActiveCompanyHeader(),
        },
      });
      if (!response.ok) throw new Error("Error obteniendo metricas de riesgo");
      return response.json();
    },
  });

  return (
    <AppLayout
      title="Dashboard de Riesgo"
      subtitle={`Salud de cartera y mora proyectada${company ? ` — ${company.nombre}` : ""}`}
    >
      {isLoading ? (
        <p className="text-sm text-gray-500">Cargando metricas de riesgo...</p>
      ) : isError ? (
        <p className="text-sm text-red-600">No se pudieron cargar las metricas de riesgo.</p>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(riskData?.portfolioHealth || []).map((stat) => (
              <Card key={stat.estado} className="border-gray-200 shadow-xl">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">{stat.estado}</CardTitle>
                  {stat.estado === "Sana" ? (
                    <CheckCircle className="h-4 w-4 text-emerald-500" />
                  ) : (
                    <AlertCircle className="h-4 w-4 text-red-500" />
                  )}
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{stat.cantidad} creditos</div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Monto: {fmt(Number(stat.monto_total || 0))}
                  </p>
                </CardContent>
              </Card>
            ))}
            {(riskData?.portfolioHealth || []).length === 0 && (
              <Card className="border-gray-200 shadow-xl sm:col-span-2 lg:col-span-3">
                <CardContent className="p-5 text-sm text-gray-500">
                  Sin cartera activa registrada para esta empresa.
                </CardContent>
              </Card>
            )}
          </div>

          <Card className="border-gray-200 shadow-xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                <TrendingDown className="h-5 w-5 text-orange-500" />
                Mora Proyectada (Proximos 30 dias)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-orange-600 sm:text-3xl">
                {fmt(Number(riskData?.projectedMora?.monto_proyectado_30_dias || 0))}
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                Basado en {riskData?.projectedMora?.cuotas_proyectadas || 0} cuotas por vencer.
              </p>
            </CardContent>
          </Card>

          <Card className="border-gray-200 shadow-xl">
            <CardHeader>
              <CardTitle className="text-base sm:text-lg">Clientes con Mayor Riesgo (DPD)</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {(riskData?.riskyClients || []).map((client) => (
                  <div
                    key={`${client.id}-${client.loan_id}`}
                    className="flex flex-wrap items-center justify-between gap-2 border-b pb-3 last:border-b-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-gray-900">{client.full_name}</p>
                      <p className="text-xs text-muted-foreground">
                        Credito {client.loan_code || `#${client.loan_id}`}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-red-600">{client.dpd} dias de mora</p>
                      <p className="text-xs font-medium text-gray-600">
                        Monto: {fmt(Number(client.monto_solicitado || 0))}
                      </p>
                    </div>
                  </div>
                ))}
                {(riskData?.riskyClients || []).length === 0 && (
                  <p className="text-sm text-gray-500">No hay clientes en mora actualmente.</p>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </AppLayout>
  );
};

export default RiskDashboard;
