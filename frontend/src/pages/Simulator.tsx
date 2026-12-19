import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Download, FileDown, Minus, Plus, Printer, RefreshCw } from "lucide-react";
import { downloadReportPdf } from "@/lib/pdfGenerator";
import AppLayout from "@/components/AppLayout";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { formatCompanyCurrency } from "@/lib/companyApi";
import { calculateLoan } from "@/lib/dashboardApi";
import { SIMULATION_DRAFT_STORAGE_KEY, type SimulationDraft } from "@/lib/simulationDraft";

interface AmortizationRow {
  numeroCuota: number;
  fechaVencimiento: string;
  capital: number;
  interes: number;
  seguroVida: number;
  seguroDanos: number;
  cuotaTotal: number;
  saldoCapital: number;
}

interface SimulationResponse {
  calculation: {
    cuotaReferencial: number;
    totalComision: number;
    totalCuotas?: number;
  };
  rates: {
    seguroVidaPct: number;
    seguroDanosPct: number;
    comisionPct: number;
  };
  amortization: AmortizationRow[];
}

const escapeHtml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const escapeCsvValue = (value: string) =>
  value.includes(",") || value.includes("\n") || value.includes('"')
    ? `"${value.replaceAll('"', '""')}"`
    : value;

const oneMonthFromNow = () => {
  const d = new Date();
  d.setMonth(d.getMonth() + 1);
  return `${d.getFullYear()}-${`${d.getMonth() + 1}`.padStart(2, "0")}-${`${d.getDate()}`.padStart(2, "0")}`;
};

const AMOUNT_PRESETS = [10000, 25000, 50000, 100000, 200000];
const TERM_PRESETS = [6, 12, 18, 24, 36, 48];

const Simulator = () => {
  const navigate = useNavigate();
  const { company, activeCompanyId, companyParameters, catalogs } = useAuth();

  const loanTypeOptions = useMemo(() => {
    const items = catalogs.TIPO_CREDITO || [];
    return items.length > 0
      ? items
      : [
          { id: 1, grupo: "TIPO_CREDITO", codigo: "PERSONAL", nombre: "Personal", orden: 1, activo: true },
          { id: 2, grupo: "TIPO_CREDITO", codigo: "COMERCIAL", nombre: "Comercial", orden: 2, activo: true },
          { id: 3, grupo: "TIPO_CREDITO", codigo: "HIPOTECARIO", nombre: "Hipotecario", orden: 3, activo: true },
        ];
  }, [catalogs.TIPO_CREDITO]);

  const frequencyOptions = useMemo(() => {
    const items = catalogs.FRECUENCIA_PAGO || [];
    return items.length > 0
      ? items
      : [
          { id: 1, grupo: "FRECUENCIA_PAGO", codigo: "SEMANAL", nombre: "Semanal", orden: 1, activo: true },
          { id: 2, grupo: "FRECUENCIA_PAGO", codigo: "QUINCENAL", nombre: "Quincenal", orden: 2, activo: true },
          { id: 3, grupo: "FRECUENCIA_PAGO", codigo: "MENSUAL", nombre: "Mensual", orden: 3, activo: true },
        ];
  }, [catalogs.FRECUENCIA_PAGO]);

  const [amount, setAmount] = useState(companyParameters.montoDefault);
  const [termMonths, setTermMonths] = useState(companyParameters.plazoDefault);
  const [frequency, setFrequency] = useState<"SEMANAL" | "QUINCENAL" | "MENSUAL">("MENSUAL");
  const [annualRate, setAnnualRate] = useState(companyParameters.tasaDefault);
  const [commissionPct, setCommissionPct] = useState(companyParameters.comisionPct);
  const [loanType, setLoanType] = useState(loanTypeOptions[0]?.codigo || "PERSONAL");
  const [destino, setDestino] = useState("");
  const [firstDueDate, setFirstDueDate] = useState(oneMonthFromNow());
  const [simulation, setSimulation] = useState<SimulationResponse | null>(null);
  const [loadingSimulation, setLoadingSimulation] = useState(false);
  const [simulationError, setSimulationError] = useState("");
  const [retryCounter, setRetryCounter] = useState(0);

  useEffect(() => {
    setAmount(companyParameters.montoDefault);
    setTermMonths(companyParameters.plazoDefault);
    setAnnualRate(companyParameters.tasaDefault);
    setCommissionPct(companyParameters.comisionPct);
  }, [activeCompanyId, companyParameters]);

  useEffect(() => {
    if (loanTypeOptions.length > 0 && !loanTypeOptions.some((item) => item.codigo === loanType)) {
      setLoanType(loanTypeOptions[0].codigo);
    }
  }, [loanType, loanTypeOptions]);

  const fmt = (value: number) => formatCompanyCurrency(value, company);
  const dateLocale = company?.moneda_locale || "es-NI";
  const currencyCode = company?.moneda_codigo || "NIO";
  const stepValue = Math.max(1000, companyParameters.montoStep || 5000);

  useEffect(() => {
    let cancelled = false;

    if (!Number.isFinite(amount) || amount <= 0) {
      setSimulation(null);
      setLoadingSimulation(false);
      setSimulationError("El monto debe ser mayor a 0 para calcular la simulacion.");
      return;
    }

    if (!Number.isInteger(termMonths) || termMonths <= 0) {
      setSimulation(null);
      setLoadingSimulation(false);
      setSimulationError("El plazo debe ser mayor a 0 meses.");
      return;
    }

    const parsedDate = firstDueDate ? new Date(firstDueDate) : null;
    if (!firstDueDate || !parsedDate || Number.isNaN(parsedDate.getTime())) {
      setSimulation(null);
      setLoadingSimulation(false);
      setSimulationError("Ingresa una fecha valida de primer vencimiento.");
      return;
    }

    const t = setTimeout(async () => {
      try {
        setLoadingSimulation(true);
        setSimulationError("");
        const result = await calculateLoan({
          monto_solicitado: amount,
          plazo_meses: termMonths,
          frecuencia: frequency,
          tasa_interes: annualRate,
          comisionPct: commissionPct,
          firstDueDate,
        });
        if (!cancelled) {
          setSimulation(result);
        }
      } catch (error) {
        if (!cancelled) {
          setSimulation(null);
          setSimulationError(
            error instanceof Error && error.message
              ? error.message
              : "No se pudo calcular la simulacion. Verifica los datos o intenta nuevamente.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingSimulation(false);
        }
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [amount, termMonths, frequency, annualRate, commissionPct, firstDueDate, activeCompanyId, retryCounter]);

  const launchApplication = () => {
    if (!simulation) {
      toast({
        title: "Simulacion incompleta",
        description: "Calcula primero la cuota para iniciar el tramite.",
        variant: "destructive",
      });
      return;
    }

    const draft: SimulationDraft = {
      monto_solicitado: amount,
      plazo_meses: termMonths,
      frecuencia: frequency,
      tasa_interes: annualRate,
      tipo_credito: loanType,
      destino: destino.trim(),
      firstDueDate,
      rates: simulation.rates,
      calculation: simulation.calculation,
      amortization: simulation.amortization,
    };

    sessionStorage.setItem(SIMULATION_DRAFT_STORAGE_KEY, JSON.stringify(draft));
    navigate("/requests/new", { state: { simulationDraft: draft } });
  };

  const firstInstallment = simulation?.amortization?.[0];
  const amortizationRows = simulation?.amortization || [];
  const totalProjected = useMemo(
    () =>
      simulation?.calculation?.totalCuotas ??
      amortizationRows.reduce((sum, row) => sum + Number(row.cuotaTotal || 0), 0),
    [simulation, amortizationRows],
  );

  const downloadAmortizationPdf = () => {
    if (amortizationRows.length === 0 || !simulation?.calculation) return;
    downloadReportPdf(
      {
        title: "Simulacion de Credito — Plan Proyectado",
        subtitle: `Tipo: ${loanType} · Frecuencia: ${frequency} · Plazo: ${termMonths} meses`,
        companyName: company?.nombre || "Credia",
        generatedDate: new Date().toLocaleDateString(dateLocale),
        summaryItems: [
          { label: "Monto solicitado", value: fmt(amount) },
          { label: "Cuota referencial", value: fmt(simulation.calculation.cuotaReferencial) },
          { label: "Comision desembolso", value: fmt(simulation.calculation.totalComision) },
          { label: "Total proyectado", value: fmt(totalProjected) },
        ],
        columns: [
          "Cuota",
          "Fecha",
          "Capital",
          "Interes",
          "Seg. Vida",
          "Seg. Danos",
          "Cuota Total",
          "Saldo",
        ],
        rows: amortizationRows.map((row) => [
          String(row.numeroCuota),
          new Date(row.fechaVencimiento).toLocaleDateString(dateLocale),
          fmt(row.capital),
          fmt(row.interes),
          fmt(row.seguroVida),
          fmt(row.seguroDanos),
          fmt(row.cuotaTotal),
          fmt(row.saldoCapital),
        ]),
      },
      "simulacion-credito.pdf",
    );
  };

  const downloadAmortizationCsv = () => {
    if (amortizationRows.length === 0) return;

    const header = [
      "Cuota",
      "Fecha",
      "Capital",
      "Interes",
      "Seguro Vida",
      "Seguro Danos",
      "Cuota Total",
      "Saldo",
      "Estado",
    ];

    const rows = amortizationRows.map((row) =>
      [
        String(row.numeroCuota),
        new Date(row.fechaVencimiento).toLocaleDateString(dateLocale),
        fmt(row.capital),
        fmt(row.interes),
        fmt(row.seguroVida),
        fmt(row.seguroDanos),
        fmt(row.cuotaTotal),
        fmt(row.saldoCapital),
        "Pendiente",
      ]
        .map(escapeCsvValue)
        .join(","),
    );

    const csv = [header.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "tabla-amortizacion-proyectada.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const printAmortization = () => {
    if (amortizationRows.length === 0) return;

    const rowsHtml = amortizationRows
      .map(
        (row) => `
          <tr>
            <td>${row.numeroCuota}</td>
            <td>${escapeHtml(new Date(row.fechaVencimiento).toLocaleDateString(dateLocale))}</td>
            <td>${escapeHtml(fmt(row.capital))}</td>
            <td>${escapeHtml(fmt(row.interes))}</td>
            <td>${escapeHtml(fmt(row.seguroVida))}</td>
            <td>${escapeHtml(fmt(row.seguroDanos))}</td>
            <td>${escapeHtml(fmt(row.cuotaTotal))}</td>
            <td>${escapeHtml(fmt(row.saldoCapital))}</td>
            <td>Pendiente</td>
          </tr>`,
      )
      .join("");

    const html = `
      <!DOCTYPE html>
      <html lang="es">
        <head>
          <meta charset="UTF-8" />
          <title>Tabla de amortizacion proyectada</title>
          <style>
            body { font-family: Arial, sans-serif; margin: 24px; color: #111827; }
            h1 { margin-bottom: 6px; font-size: 22px; }
            p { margin: 0 0 16px; color: #4b5563; }
            table { width: 100%; border-collapse: collapse; font-size: 12px; }
            th, td { border: 1px solid #d1d5db; padding: 8px; text-align: left; }
            th { background: #f3f4f6; }
          </style>
        </head>
        <body>
          <h1>Tabla de amortizacion proyectada</h1>
          <p>Simulacion de credito — ${escapeHtml(company?.nombre || "Credia")}</p>
          <table>
            <thead>
              <tr>
                <th>Cuota</th>
                <th>Fecha</th>
                <th>Capital</th>
                <th>Interes</th>
                <th>Seg. Vida</th>
                <th>Seg. Danos</th>
                <th>Cuota Total</th>
                <th>Saldo</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </body>
      </html>
    `;

    const printWindow = window.open("", "_blank", "width=1100,height=800");
    if (!printWindow) return;
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  };

  return (
    <AppLayout
      title="Simulador de Credito"
      subtitle="Calculo instantaneo con sistema frances, seguros y parametros configurados"
    >
      <div className="grid gap-6 xl:grid-cols-12">
        {/* Columna Izquierda: Entrada estilo Osmo Wallet (Sin Sliders) */}
        <div className="min-w-0 space-y-5 xl:col-span-5">
          {/* Tarjeta principal de Monto */}
          <div className="osmo-card p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-muted-foreground">Monto a financiar</span>
              <span className="rounded-full bg-primary/15 px-2.5 py-1 text-[11px] font-bold text-primary dark:text-foreground">
                {currencyCode}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 py-1">
              <button
                type="button"
                onClick={() => setAmount((prev) => Math.max(0, prev - stepValue))}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-muted/50 text-foreground transition hover:bg-muted"
                aria-label="Disminuir monto"
              >
                <Minus className="h-4 w-4" />
              </button>

              <div className="flex min-w-0 flex-1 items-baseline justify-center gap-1.5">
                <Input
                  type="number"
                  min={0}
                  step={stepValue}
                  value={amount}
                  onChange={(e) => setAmount(Math.max(0, Number(e.target.value) || 0))}
                  className="h-auto border-0 bg-transparent p-0 text-center text-3xl font-extrabold tracking-tight tabular-nums shadow-none focus-visible:ring-0 sm:text-4xl"
                />
              </div>

              <button
                type="button"
                onClick={() => setAmount((prev) => prev + stepValue)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-muted/50 text-foreground transition hover:bg-muted"
                aria-label="Aumentar monto"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-1 text-center text-xs font-medium text-muted-foreground tabular-nums">
              {fmt(amount)}
            </p>

            <div className="mt-4 flex flex-wrap justify-center gap-1.5">
              {AMOUNT_PRESETS.map((preset) => {
                const active = amount === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAmount(preset)}
                    className={`rounded-full px-3 py-1.5 text-xs font-bold tabular-nums transition ${
                      active
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground"
                    }`}
                  >
                    {preset / 1000}k
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tarjeta de Plazo, Frecuencia y Parámetros */}
          <div className="osmo-card space-y-5 p-5 sm:p-6">
            {/* Plazo */}
            <div>
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-muted-foreground">Plazo del credito</span>
                <div className="flex items-center gap-1.5">
                  <Input
                    type="number"
                    min={1}
                    max={companyParameters.plazoMax || 120}
                    value={termMonths}
                    onChange={(e) => setTermMonths(Math.max(0, Math.round(Number(e.target.value) || 0)))}
                    className="h-8 w-16 rounded-xl border-border bg-muted/40 text-center text-xs font-bold tabular-nums"
                  />
                  <span className="text-xs font-medium text-muted-foreground">meses</span>
                </div>
              </div>
              <div className="grid grid-cols-6 gap-1.5">
                {TERM_PRESETS.map((m) => {
                  const active = termMonths === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setTermMonths(m)}
                      className={`rounded-2xl py-2 text-xs font-bold tabular-nums transition ${
                        active
                          ? "bg-primary text-primary-foreground shadow-sm"
                          : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground"
                      }`}
                    >
                      {m}m
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Frecuencia segmentada */}
            <div>
              <span className="mb-2.5 block text-xs font-semibold text-muted-foreground">Frecuencia de pago</span>
              <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-muted/60 p-1">
                {frequencyOptions.map((item) => {
                  const active = frequency === item.codigo;
                  return (
                    <button
                      key={item.codigo}
                      type="button"
                      onClick={() => setFrequency(item.codigo as "SEMANAL" | "QUINCENAL" | "MENSUAL")}
                      className={`rounded-xl py-2 text-xs font-bold transition ${
                        active
                          ? "bg-card text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {item.nombre}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Grid de campos secundarios */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-border bg-muted/30 p-3">
                <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
                  Tasa por periodo (%)
                </label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={annualRate}
                  onChange={(e) => setAnnualRate(Math.max(0, Number(e.target.value) || 0))}
                  className="h-8 border-0 bg-transparent p-0 text-base font-bold tabular-nums shadow-none focus-visible:ring-0"
                />
              </div>

              <div className="rounded-2xl border border-border bg-muted/30 p-3">
                <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
                  Comision desembolso (%)
                </label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={commissionPct}
                  onChange={(e) => setCommissionPct(Math.max(0, Number(e.target.value) || 0))}
                  className="h-8 border-0 bg-transparent p-0 text-base font-bold tabular-nums shadow-none focus-visible:ring-0"
                />
              </div>

              <div className="rounded-2xl border border-border bg-muted/30 p-3">
                <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
                  Primer vencimiento
                </label>
                <Input
                  type="date"
                  value={firstDueDate}
                  onChange={(e) => setFirstDueDate(e.target.value)}
                  className="h-8 border-0 bg-transparent p-0 text-xs font-bold shadow-none focus-visible:ring-0"
                />
              </div>

              <div className="rounded-2xl border border-border bg-muted/30 p-3">
                <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
                  Tipo de credito
                </label>
                <Select value={loanType} onValueChange={setLoanType}>
                  <SelectTrigger className="h-8 border-0 bg-transparent p-0 text-sm font-bold shadow-none focus:ring-0">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {loanTypeOptions.map((item) => (
                      <SelectItem key={item.codigo} value={item.codigo}>
                        {item.nombre}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="rounded-2xl border border-border bg-muted/30 p-3 sm:col-span-2">
                <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
                  Destino del credito
                </label>
                <Input
                  value={destino}
                  onChange={(e) => setDestino(e.target.value)}
                  placeholder="Opcional (ej. Capital de trabajo)"
                  className="h-8 border-0 bg-transparent p-0 text-sm font-medium shadow-none focus-visible:ring-0"
                />
              </div>
            </div>

            {simulationError && (
              <Alert variant="destructive" className="rounded-2xl">
                <AlertDescription className="flex flex-col gap-2 text-xs sm:flex-row sm:items-center sm:justify-between">
                  <span>{simulationError}</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 shrink-0 rounded-full"
                    onClick={() => setRetryCounter((c) => c + 1)}
                  >
                    <RefreshCw className="mr-1 h-3 w-3" />
                    Reintentar
                  </Button>
                </AlertDescription>
              </Alert>
            )}
          </div>
        </div>

        {/* Columna Derecha: Hero Cuota + Plan de Pagos (con min-w-0!) */}
        <div className="min-w-0 space-y-5 xl:col-span-7">
          {/* Hero Summary Card estilo limpio Stripe/Notion */}
          <div className="osmo-hero rounded-3xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="font-semibold">Cuota referencial ({frequency})</span>
              <span className="rounded-full bg-muted px-3 py-1 font-bold text-foreground">
                {amortizationRows.length} cuotas
              </span>
            </div>

            <p className="mt-2 text-3xl font-extrabold tracking-tight tabular-nums text-foreground sm:text-4xl">
              {loadingSimulation
                ? "Calculando..."
                : simulation?.calculation
                  ? fmt(simulation.calculation.cuotaReferencial)
                  : "—"}
            </p>

            {firstInstallment && simulation?.calculation && (
              <div className="mt-5 space-y-2 rounded-2xl border border-border bg-muted/40 p-4 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Capital (1ra cuota)</span>
                  <strong className="tabular-nums text-foreground">{fmt(firstInstallment.capital)}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Interes (1ra cuota)</span>
                  <strong className="tabular-nums text-foreground">{fmt(firstInstallment.interes)}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Seguro vida ({simulation.rates.seguroVidaPct}%)</span>
                  <strong className="tabular-nums text-foreground">{fmt(firstInstallment.seguroVida)}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Seguro danos ({simulation.rates.seguroDanosPct}%)</span>
                  <strong className="tabular-nums text-foreground">{fmt(firstInstallment.seguroDanos)}</strong>
                </div>
                <div className="flex justify-between border-t border-border pt-2">
                  <span className="text-muted-foreground">Comision desembolso ({simulation.rates.comisionPct}%)</span>
                  <strong className="tabular-nums text-foreground">
                    {fmt(simulation.calculation.totalComision)}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Total proyectado</span>
                  <strong className="tabular-nums text-foreground">{fmt(totalProjected)}</strong>
                </div>
              </div>
            )}

            <Button
              type="button"
              disabled={!simulation || loadingSimulation}
              onClick={launchApplication}
              className="osmo-glow mt-5 h-12 w-full rounded-full bg-primary text-sm font-extrabold text-primary-foreground transition hover:bg-primary/90 disabled:opacity-50"
            >
              {loadingSimulation ? (
                "Calculando..."
              ) : (
                <>
                  <span>Iniciar Solicitud con estos datos</span>
                  <ArrowRight className="ml-2 h-4 w-4" />
                </>
              )}
            </Button>
          </div>

          {/* Plan de amortización proyectada */}
          <div className="osmo-card p-5 sm:p-6">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-base font-bold text-foreground">Plan de amortizacion proyectada</h3>
                <p className="text-xs text-muted-foreground">
                  {amortizationRows.length > 0
                    ? `${amortizationRows.length} cuotas calculadas`
                    : "Ajusta los parametros para ver el calendario de pagos"}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  className="rounded-full bg-primary font-bold text-primary-foreground hover:bg-primary/90"
                  onClick={downloadAmortizationPdf}
                  disabled={amortizationRows.length === 0}
                >
                  <FileDown className="mr-1.5 h-3.5 w-3.5" />
                  PDF
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="rounded-full border-border"
                  onClick={printAmortization}
                  disabled={amortizationRows.length === 0}
                >
                  <Printer className="mr-1.5 h-3.5 w-3.5" />
                  Imprimir
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="rounded-full border-border"
                  onClick={downloadAmortizationCsv}
                  disabled={amortizationRows.length === 0}
                >
                  <Download className="mr-1.5 h-3.5 w-3.5" />
                  CSV
                </Button>
              </div>
            </div>

            {amortizationRows.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Sin cuotas proyectadas para mostrar.
              </p>
            ) : (
              <>
                {/* Vista Móvil: Tarjetas limpias tipo movimientos Osmo */}
                <div className="space-y-2.5 sm:hidden">
                  {amortizationRows.map((r) => (
                    <div
                      key={r.numeroCuota}
                      className="flex items-center justify-between gap-3 rounded-2xl bg-muted/40 p-3.5"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-extrabold text-primary dark:text-foreground">
                          #{r.numeroCuota}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-foreground">
                            {new Date(r.fechaVencimiento).toLocaleDateString(dateLocale)}
                          </p>
                          <p className="truncate text-[11px] text-muted-foreground tabular-nums">
                            Cap {fmt(r.capital)} · Int {fmt(r.interes)}
                          </p>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-xs font-extrabold tabular-nums text-foreground">
                          {fmt(r.cuotaTotal)}
                        </p>
                        <p className="text-[10px] text-muted-foreground tabular-nums">
                          Saldo {fmt(r.saldoCapital)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Vista Tablet/Desktop: Tabla contenida sin desbordar */}
                <div className="hidden overflow-x-auto rounded-2xl border border-border sm:block">
                  <Table className="min-w-[720px]">
                    <TableHeader>
                      <TableRow className="border-border hover:bg-transparent">
                        <TableHead>#</TableHead>
                        <TableHead>Fecha</TableHead>
                        <TableHead className="text-right">Capital</TableHead>
                        <TableHead className="text-right">Interes</TableHead>
                        <TableHead className="text-right">Seg. Vida</TableHead>
                        <TableHead className="text-right">Seg. Danos</TableHead>
                        <TableHead className="text-right">Cuota Total</TableHead>
                        <TableHead className="text-right">Saldo</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {amortizationRows.map((r) => (
                        <TableRow key={r.numeroCuota} className="border-border tabular-nums">
                          <TableCell className="whitespace-nowrap font-bold">{r.numeroCuota}</TableCell>
                          <TableCell className="whitespace-nowrap text-muted-foreground">
                            {new Date(r.fechaVencimiento).toLocaleDateString(dateLocale)}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-right">{fmt(r.capital)}</TableCell>
                          <TableCell className="whitespace-nowrap text-right">{fmt(r.interes)}</TableCell>
                          <TableCell className="whitespace-nowrap text-right text-muted-foreground">
                            {fmt(r.seguroVida)}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-right text-muted-foreground">
                            {fmt(r.seguroDanos)}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-right font-bold text-primary dark:text-foreground">
                            {fmt(r.cuotaTotal)}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-right text-muted-foreground">
                            {fmt(r.saldoCapital)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </AppLayout>
  );
};

export default Simulator;
