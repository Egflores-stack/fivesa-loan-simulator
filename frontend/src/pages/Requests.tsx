import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import AppLayout from "@/components/AppLayout";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { formatCompanyCurrency } from "@/lib/companyApi";
import {
  ApiRequestError,
  approveLoan,
  calculateLoan,
  checkClientExists,
  createLoan,
  getClientById,
  getClients,
  getLoans,
  rejectLoan,
} from "@/lib/dashboardApi";
import { SIMULATION_DRAFT_STORAGE_KEY, type SimulationDraft } from "@/lib/simulationDraft";

type Step = 1 | 2 | 3 | 4;
type FieldErrors = Record<string, string>;
type ClientOptionSource = {
  id: number;
  full_name?: string;
  nombres?: string;
  apellidos?: string;
  identificacion?: string;
};
type LoanRow = {
  id: number;
  codigo: string;
  cliente_nombre: string;
  cliente_email?: string;
  tipo_credito: string;
  monto_solicitado: number;
  tasa_interes: number;
  plazo_meses: number;
  estado: string;
  fecha_solicitud: string;
  asesor_nombre?: string;
  cuota_referencial?: number;
};
type FormState = {
  cliente: {
    identificacion: string;
    tipo_identificacion: string;
    nombres: string;
    apellidos: string;
    telefono_1: string;
    telefono_2: string;
    email: string;
    direccion: string;
  };
  perfil: { actividadEconomica: string; lugarTrabajo: string; antiguedadLaboral: string };
  analisis: {
    salarioBruto: number;
    deduccionInss: number;
    deduccionIr: number;
    egresoAlquiler: number;
    egresoServicios: number;
    egresoAlimentacion: number;
  };
  garantias: Array<{ descripcion: string; valorEstimado: number }>;
  referencias: Array<{ nombre: string; telefono: string; parentesco: string }>;
  observaciones: string;
};

const initialForm: FormState = {
  cliente: {
    identificacion: "",
    tipo_identificacion: "DNI",
    nombres: "",
    apellidos: "",
    telefono_1: "",
    telefono_2: "",
    email: "",
    direccion: "",
  },
  perfil: { actividadEconomica: "", lugarTrabajo: "", antiguedadLaboral: "" },
  analisis: {
    salarioBruto: 0,
    deduccionInss: 0,
    deduccionIr: 0,
    egresoAlquiler: 0,
    egresoServicios: 0,
    egresoAlimentacion: 0,
  },
  garantias: [{ descripcion: "", valorEstimado: 0 }],
  referencias: [
    { nombre: "", telefono: "", parentesco: "" },
    { nombre: "", telefono: "", parentesco: "" },
  ],
  observaciones: "",
};

const steps: Array<{ id: Step; label: string }> = [
  { id: 1, label: "Datos Cliente" },
  { id: 2, label: "Perfil" },
  { id: 3, label: "Analisis" },
  { id: 4, label: "Garantias/Referencias" },
];

const statusOptions = [
  { value: "TODOS", label: "Todos" },
  { value: "PENDIENTE", label: "Pendientes" },
  { value: "APROBADO", label: "Aprobados" },
  { value: "COMPLETADO", label: "Completados" },
  { value: "RECHAZADO", label: "Rechazados" },
];

const safeNum = (v: number) => (Number.isFinite(v) ? v : 0);
const err = (m: FieldErrors, k: string) => (m[k] ? <p className="text-xs font-medium text-red-600">{m[k]}</p> : null);
const nextStep = (s: Step): Step => (s === 1 ? 2 : s === 2 ? 3 : 4);
const prevStep = (s: Step): Step => (s === 4 ? 3 : s === 3 ? 2 : 1);
const oneMonthFromNow = () => {
  const d = new Date();
  d.setMonth(d.getMonth() + 1);
  return `${d.getFullYear()}-${`${d.getMonth() + 1}`.padStart(2, "0")}-${`${d.getDate()}`.padStart(2, "0")}`;
};

const Requests = () => {
  const { user, company, activeCompanyId, companyParameters, catalogs } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const isFormMode = location.pathname === "/requests/new";
  const isAuthorizationMode = location.pathname === "/authorizations";
  const canAuthorize = user?.role === "Administrador" || user?.role === "Supervisor";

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

  const idTypeOptions = useMemo(() => {
    const items = catalogs.TIPO_IDENTIFICACION || [];
    return items.length > 0
      ? items
      : [
          { id: 1, grupo: "TIPO_IDENTIFICACION", codigo: "DNI", nombre: "Cedula / DNI", orden: 1, activo: true },
          { id: 2, grupo: "TIPO_IDENTIFICACION", codigo: "PASAPORTE", nombre: "Pasaporte", orden: 2, activo: true },
          { id: 3, grupo: "TIPO_IDENTIFICACION", codigo: "RUC", nombre: "RUC", orden: 3, activo: true },
        ];
  }, [catalogs.TIPO_IDENTIFICACION]);

  const fmt = (value: number) => formatCompanyCurrency(value, company);
  const dateLocale = company?.moneda_locale || "es-NI";

  const [rows, setRows] = useState<LoanRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("PENDIENTE");
  const [selectedLoan, setSelectedLoan] = useState<LoanRow | null>(null);
  const [showDetailsDialog, setShowDetailsDialog] = useState(false);
  const [showApprovalDialog, setShowApprovalDialog] = useState(false);
  const [showRejectionDialog, setShowRejectionDialog] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [simulationDraft, setSimulationDraft] = useState<SimulationDraft | null>(null);
  const [creditAmount, setCreditAmount] = useState(companyParameters.montoDefault);
  const [creditTermMonths, setCreditTermMonths] = useState(companyParameters.plazoDefault);
  const [creditFrequency, setCreditFrequency] = useState<"SEMANAL" | "QUINCENAL" | "MENSUAL">("MENSUAL");
  const [creditAnnualRate, setCreditAnnualRate] = useState(companyParameters.tasaDefault);
  const [creditCommissionPct, setCreditCommissionPct] = useState(companyParameters.comisionPct);
  const [creditLoanType, setCreditLoanType] = useState(loanTypeOptions[0]?.codigo || "PERSONAL");
  const [creditDestino, setCreditDestino] = useState("");
  const [creditFirstDueDate, setCreditFirstDueDate] = useState(oneMonthFromNow());
  const [editingCreditParams, setEditingCreditParams] = useState(false);
  const [loadingCreditCalc, setLoadingCreditCalc] = useState(false);
  const [creditCalcError, setCreditCalcError] = useState("");
  const [clientOptions, setClientOptions] = useState<Array<{ id: number; label: string }>>([]);
  const [selectedClientId, setSelectedClientId] = useState<string>("");
  const [form, setForm] = useState<FormState>(initialForm);
  const [step, setStep] = useState<Step>(1);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);
  const [existingClientId, setExistingClientId] = useState<number | null>(null);
  const [existingClientNotice, setExistingClientNotice] = useState("");

  useEffect(() => {
    if (!isFormMode) return;
    const hydrateFromDraft = (draft: SimulationDraft) => {
      setSimulationDraft(draft);
      setCreditAmount(draft.monto_solicitado);
      setCreditTermMonths(draft.plazo_meses);
      setCreditFrequency(draft.frecuencia);
      setCreditAnnualRate(draft.tasa_interes);
      setCreditCommissionPct(draft.rates?.comisionPct ?? companyParameters.comisionPct);
      setCreditLoanType(draft.tipo_credito || loanTypeOptions[0]?.codigo || "PERSONAL");
      setCreditDestino(draft.destino || "");
      setCreditFirstDueDate(draft.firstDueDate || oneMonthFromNow());
      setEditingCreditParams(false);
      setCreditCalcError("");
    };

    const fromRoute = (location.state as { simulationDraft?: SimulationDraft } | null)?.simulationDraft;
    if (fromRoute) {
      hydrateFromDraft(fromRoute);
      return;
    }

    const raw = sessionStorage.getItem(SIMULATION_DRAFT_STORAGE_KEY);
    if (raw) {
      try {
        hydrateFromDraft(JSON.parse(raw) as SimulationDraft);
        return;
      } catch {
        sessionStorage.removeItem(SIMULATION_DRAFT_STORAGE_KEY);
      }
    }

    setSimulationDraft(null);
    setCreditAmount(companyParameters.montoDefault);
    setCreditTermMonths(companyParameters.plazoDefault);
    setCreditFrequency("MENSUAL");
    setCreditAnnualRate(companyParameters.tasaDefault);
    setCreditCommissionPct(companyParameters.comisionPct);
    setCreditLoanType(loanTypeOptions[0]?.codigo || "PERSONAL");
    setCreditDestino("");
    setCreditFirstDueDate(oneMonthFromNow());
    setEditingCreditParams(true);
  }, [isFormMode, location.state, activeCompanyId, companyParameters, loanTypeOptions]);

  useEffect(() => {
    if (!isFormMode || !editingCreditParams) return;
    let cancelled = false;

    if (!Number.isFinite(creditAmount) || creditAmount <= 0) {
      setSimulationDraft(null);
      setLoadingCreditCalc(false);
      setCreditCalcError("El monto debe ser mayor a 0.");
      return;
    }
    if (!Number.isInteger(creditTermMonths) || creditTermMonths <= 0) {
      setSimulationDraft(null);
      setLoadingCreditCalc(false);
      setCreditCalcError("El plazo debe ser mayor a 0 meses.");
      return;
    }
    const parsedDate = creditFirstDueDate ? new Date(creditFirstDueDate) : null;
    if (!creditFirstDueDate || !parsedDate || Number.isNaN(parsedDate.getTime())) {
      setSimulationDraft(null);
      setLoadingCreditCalc(false);
      setCreditCalcError("Ingresa una fecha valida de primer vencimiento.");
      return;
    }

    const timer = setTimeout(async () => {
      try {
        setLoadingCreditCalc(true);
        setCreditCalcError("");
        const result = await calculateLoan({
          monto_solicitado: creditAmount,
          plazo_meses: creditTermMonths,
          frecuencia: creditFrequency,
          tasa_interes: creditAnnualRate,
          comisionPct: creditCommissionPct,
          firstDueDate: creditFirstDueDate,
        });
        if (!cancelled) {
          setSimulationDraft({
            monto_solicitado: creditAmount,
            plazo_meses: creditTermMonths,
            frecuencia: creditFrequency,
            tasa_interes: creditAnnualRate,
            tipo_credito: creditLoanType,
            destino: creditDestino.trim(),
            firstDueDate: creditFirstDueDate,
            rates: result.rates,
            calculation: result.calculation,
            amortization: result.amortization,
          });
        }
      } catch (error) {
        if (!cancelled) {
          setSimulationDraft(null);
          setCreditCalcError(
            error instanceof Error && error.message
              ? error.message
              : "No se pudo calcular la cuota del credito.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingCreditCalc(false);
        }
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    isFormMode,
    editingCreditParams,
    creditAmount,
    creditTermMonths,
    creditFrequency,
    creditAnnualRate,
    creditCommissionPct,
    creditLoanType,
    creditDestino,
    creditFirstDueDate,
    activeCompanyId,
  ]);

  useEffect(() => {
    if (!isFormMode) return;
    const loadClientOptions = async () => {
      try {
        const response = await getClients();
        const list = (response.clients || []).map((c: ClientOptionSource) => ({
          id: c.id,
          label: `${c.full_name || `${c.nombres || ""} ${c.apellidos === "." ? "" : c.apellidos || ""}`.trim()} - ${c.identificacion || ""}`,
        }));
        setClientOptions(list);
      } catch {
        setClientOptions([]);
      }
    };
    loadClientOptions();
  }, [isFormMode, activeCompanyId]);

  useEffect(() => {
    setStatusFilter(isAuthorizationMode ? "PENDIENTE" : "TODOS");
  }, [isAuthorizationMode]);

  const loadLoans = useCallback(async () => {
    try {
      setLoading(true);
      const status = statusFilter === "TODOS" ? undefined : statusFilter;
      const r = await getLoans(status);
      setRows(r.loans || []);
    } catch {
      toast({ title: "Error", description: "No se pudieron cargar las solicitudes", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    if (!isFormMode) loadLoans();
  }, [isFormMode, loadLoans, activeCompanyId]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (l) =>
        l.codigo?.toLowerCase().includes(q) ||
        l.cliente_nombre?.toLowerCase().includes(q) ||
        l.cliente_email?.toLowerCase().includes(q) ||
        l.tipo_credito?.toLowerCase().includes(q),
    );
  }, [rows, search]);

  const ingresoNeto = Math.max(0, safeNum(form.analisis.salarioBruto) - safeNum(form.analisis.deduccionInss) - safeNum(form.analisis.deduccionIr));
  const egresosFamiliares = safeNum(form.analisis.egresoAlquiler) + safeNum(form.analisis.egresoServicios) + safeNum(form.analisis.egresoAlimentacion);
  const disponibilidadFinal = ingresoNeto - egresosFamiliares;

  const checkExisting = async () => {
    const identificacion = form.cliente.identificacion.trim();
    const email = form.cliente.email.trim();
    if (!identificacion && !email) return null;
    try {
      setChecking(true);
      const result = await checkClientExists({ identificacion, email });
      const found = result.existsByIdentificacion || result.existsByEmail;
      setExistingClientId(found ? (result.clientId ?? null) : null);
      setExistingClientNotice(found ? "Cliente existente encontrado. Se vinculara automaticamente." : "");
      return result;
    } catch {
      return null;
    } finally {
      setChecking(false);
    }
  };

  const applyClientFromProfile = async (clientId: string) => {
    setSelectedClientId(clientId);
    if (!clientId) return;
    try {
      const response = await getClientById(Number(clientId));
      const client = response.client || {};
      setForm((prev) => ({
        ...prev,
        cliente: {
          ...prev.cliente,
          identificacion: client.identificacion || "",
          tipo_identificacion: client.tipo_identificacion || "DNI",
          nombres: client.nombres || client.first_name || "",
          apellidos: client.apellidos === "." ? "" : client.apellidos || client.last_name || "",
          telefono_1: client.telefono_1 || client.telefono || "",
          telefono_2: client.telefono_2 || "",
          email: client.email || "",
          direccion: client.direccion || "",
        },
        perfil: {
          ...prev.perfil,
          actividadEconomica: client.actividad_economica || client.ocupacion || "",
          lugarTrabajo: client.lugar_trabajo || "",
          antiguedadLaboral: client.antiguedad_laboral || "",
        },
        analisis: {
          ...prev.analisis,
          salarioBruto: Number(client.salario_bruto ?? client.ingreso_mensual ?? 0),
          deduccionInss: Number(client.inss ?? 0),
          deduccionIr: Number(client.ir ?? 0),
          egresoAlquiler: Number(client.egreso_alquiler ?? 0),
          egresoServicios: Number(client.egreso_servicios ?? 0),
          egresoAlimentacion: Number(client.egreso_alimentacion ?? 0),
        },
        garantias:
          prev.garantias.length > 0
            ? prev.garantias.map((item, idx) =>
                idx === 0 ? { ...item, descripcion: client.garantia_descripcion || item.descripcion || "" } : item,
              )
            : [{ descripcion: client.garantia_descripcion || "", valorEstimado: 0 }],
        referencias: [
          {
            ...prev.referencias[0],
            nombre: client.referencia_1_nombre || prev.referencias[0]?.nombre || "",
            telefono: client.referencia_1_telefono || prev.referencias[0]?.telefono || "",
          },
          {
            ...prev.referencias[1],
            nombre: client.referencia_2_nombre || prev.referencias[1]?.nombre || "",
            telefono: client.referencia_2_telefono || prev.referencias[1]?.telefono || "",
          },
        ],
      }));
      setExistingClientId(Number(clientId));
      setExistingClientNotice("Cliente existente cargado en el formulario.");
    } catch {
      toast({ title: "Error", description: "No se pudo cargar el perfil del cliente seleccionado", variant: "destructive" });
    }
  };

  const validateStep = (s: Step) => {
    const e: FieldErrors = {};
    if (s === 1) {
      if (!form.cliente.identificacion.trim()) e["cliente.identificacion"] = "La cedula es obligatoria";
      if (!form.cliente.nombres.trim()) e["cliente.nombres"] = "Los nombres son obligatorios";
      if (form.cliente.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.cliente.email.trim())) e["cliente.email"] = "Correo invalido";
    }
    if (s === 2) {
      if (!form.perfil.actividadEconomica.trim()) e["perfil.actividadEconomica"] = "Requerido";
      if (!form.perfil.lugarTrabajo.trim()) e["perfil.lugarTrabajo"] = "Requerido";
      if (!form.perfil.antiguedadLaboral.trim()) e["perfil.antiguedadLaboral"] = "Requerido";
      if (!form.referencias[0]?.nombre?.trim() || !form.referencias[0]?.telefono?.trim()) e["referencias.r1"] = "Referencia 1 incompleta";
      if (!form.referencias[1]?.nombre?.trim() || !form.referencias[1]?.telefono?.trim()) e["referencias.r2"] = "Referencia 2 incompleta";
    }
    if (s === 3 && form.analisis.salarioBruto <= 0) e["analisis.salarioBruto"] = "Debe ser mayor que 0";
    setFieldErrors(e);
    return Object.keys(e).length === 0;
  };

  const submitFivesa = async () => {
    if (!simulationDraft) return toast({ title: "Sin simulacion", description: "Debes iniciar desde Simulador", variant: "destructive" });
    if (!validateStep(4)) return toast({ title: "Datos incompletos", description: "Revisa el formulario", variant: "destructive" });
    const existing = await checkExisting();
    const totalDeducciones = safeNum(form.analisis.deduccionInss) + safeNum(form.analisis.deduccionIr);
    try {
      setSaving(true);
      setFormError("");
      await createLoan({
        ...((existing?.clientId ?? existingClientId) ? { cliente_id: existing?.clientId ?? existingClientId } : {}),
        monto_solicitado: simulationDraft.monto_solicitado,
        plazo_meses: simulationDraft.plazo_meses,
        frecuencia: simulationDraft.frecuencia,
        tasa_interes: simulationDraft.tasa_interes,
        tipo_credito: simulationDraft.tipo_credito,
        destino: simulationDraft.destino || null,
        firstDueDate: simulationDraft.firstDueDate,
        seguroVidaPct: simulationDraft.rates.seguroVidaPct,
        seguroDanosPct: simulationDraft.rates.seguroDanosPct,
        comisionPct: simulationDraft.rates.comisionPct,
        cliente: {
          ...form.cliente,
          nombres: form.cliente.nombres.trim(),
          apellidos: form.cliente.apellidos.trim(),
          actividad_economica: form.perfil.actividadEconomica,
          lugar_trabajo: form.perfil.lugarTrabajo,
          antiguedad_laboral: form.perfil.antiguedadLaboral,
          salario_bruto: form.analisis.salarioBruto,
          inss: form.analisis.deduccionInss,
          ir: form.analisis.deduccionIr,
          egreso_alquiler: form.analisis.egresoAlquiler,
          egreso_servicios: form.analisis.egresoServicios,
          egreso_alimentacion: form.analisis.egresoAlimentacion,
          garantia_descripcion: form.garantias[0]?.descripcion || "",
          referencia_1_nombre: form.referencias[0]?.nombre || "",
          referencia_1_telefono: form.referencias[0]?.telefono || "",
          referencia_2_nombre: form.referencias[1]?.nombre || "",
          referencia_2_telefono: form.referencias[1]?.telefono || "",
          ocupacion: form.perfil.actividadEconomica,
          ingreso_mensual: ingresoNeto,
          telefono: form.cliente.telefono_1,
        },
        perfil: form.perfil,
        analisis: {
          capacidadPago: {
            salarioBruto: form.analisis.salarioBruto,
            inss: form.analisis.deduccionInss,
            ir: form.analisis.deduccionIr,
            ingresoNeto,
            egresosFamiliares: {
              alquiler: form.analisis.egresoAlquiler,
              servicios: form.analisis.egresoServicios,
              alimentacion: form.analisis.egresoAlimentacion,
              total: egresosFamiliares,
            },
            disponibilidadFinal,
            deduccionesTotales: totalDeducciones,
          },
        },
        garantias: form.garantias,
        referencias: form.referencias,
        observaciones: form.observaciones,
      });
      sessionStorage.removeItem(SIMULATION_DRAFT_STORAGE_KEY);
      setForm(initialForm);
      setStep(1);
      setFieldErrors({});
      setFormError("");
      setExistingClientId(null);
      setExistingClientNotice("");
      setSelectedClientId("");
      toast({ title: "Solicitud registrada", description: "Guardada en bandeja de pendientes." });
      navigate("/requests");
    } catch (error) {
      let message = "No se pudo guardar la solicitud";
      const nextErrors: FieldErrors = {};
      if (error instanceof ApiRequestError) {
        message = error.message || message;
        if (error.fieldErrors && typeof error.fieldErrors === "object") Object.assign(nextErrors, error.fieldErrors);
        if (error.code === "DUPLICATE_IDENTIFICACION") {
          message = "Error: La cedula ya existe";
          nextErrors["cliente.identificacion"] = "La cedula ya existe";
          setStep(1);
        }
        if (error.code === "DUPLICATE_EMAIL") {
          message = "Error: El correo ya existe";
          nextErrors["cliente.email"] = "El correo ya existe";
          setStep(1);
        }
        if (error.code === "CLIENT_NOT_FOUND") {
          message = "Error: No se encontro el cliente";
          setFormError("No se pudo vincular el cliente. Verifica cedula/correo.");
          setStep(1);
        }
      }
      setFieldErrors((p) => ({ ...p, ...nextErrors }));
      setFormError(message);
      toast({ title: "Error", description: message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const setClient = (k: keyof FormState["cliente"], v: string) => {
    setForm((p) => ({ ...p, cliente: { ...p.cliente, [k]: v } }));
    setFieldErrors((p) => {
      const n = { ...p };
      delete n[`cliente.${k}`];
      return n;
    });
  };
  const setPerfil = (k: keyof FormState["perfil"], v: string) => {
    setForm((p) => ({ ...p, perfil: { ...p.perfil, [k]: v } }));
  };
  const setAnalisis = (k: keyof FormState["analisis"], v: string) => {
    setForm((p) => ({ ...p, analisis: { ...p.analisis, [k]: Math.max(0, Number(v) || 0) } }));
  };

  if (isFormMode) {
    return (
      <AppLayout title="Nueva Solicitud" subtitle="Stepper de captura de solicitud">
        <div className="space-y-6">
          <Card className="osmo-card">
            <CardContent className="grid grid-cols-2 gap-2 p-4 lg:grid-cols-4">
              {steps.map((s) => (
                <div
                  key={s.id}
                  className={`rounded-2xl border px-3 py-2.5 text-xs font-bold sm:text-sm ${
                    s.id === step
                      ? "osmo-glow border-primary bg-primary text-primary-foreground"
                      : s.id < step
                        ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                        : "border-border bg-muted/40 text-muted-foreground"
                  }`}
                >
                  Paso {s.id}: {s.label}
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="osmo-card">
            <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base sm:text-lg">Condiciones del credito</CardTitle>
                <CardDescription>
                  {editingCreditParams
                    ? "Define monto, plazo, frecuencia y tasa directamente o ajusta los datos del Simulador"
                    : "Datos transferidos desde Simulador"}
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-fit rounded-full border-border"
                onClick={() => setEditingCreditParams((prev) => !prev)}
              >
                {editingCreditParams ? "Ver solo resumen" : "Editar condiciones"}
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {editingCreditParams && (
                <div className="grid gap-3 rounded-2xl border border-border bg-muted/30 p-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="space-y-1.5">
                    <Label>Monto ({company?.moneda_codigo || "NIO"})</Label>
                    <Input
                      type="number"
                      min={1}
                      step={companyParameters.montoStep}
                      value={creditAmount}
                      onChange={(e) => setCreditAmount(Math.max(0, Number(e.target.value) || 0))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Plazo (meses)</Label>
                    <Input
                      type="number"
                      min={1}
                      max={companyParameters.plazoMax}
                      value={creditTermMonths}
                      onChange={(e) => setCreditTermMonths(Math.max(0, Math.round(Number(e.target.value) || 0)))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Frecuencia de pago</Label>
                    <Select
                      value={creditFrequency}
                      onValueChange={(v) => setCreditFrequency(v as "SEMANAL" | "QUINCENAL" | "MENSUAL")}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {frequencyOptions.map((item) => (
                          <SelectItem key={item.codigo} value={item.codigo}>
                            {item.nombre}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Tasa por periodo (%)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      value={creditAnnualRate}
                      onChange={(e) => setCreditAnnualRate(Math.max(0, Number(e.target.value) || 0))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Comision (%)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      value={creditCommissionPct}
                      onChange={(e) => setCreditCommissionPct(Math.max(0, Number(e.target.value) || 0))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Primer vencimiento</Label>
                    <Input
                      type="date"
                      value={creditFirstDueDate}
                      onChange={(e) => setCreditFirstDueDate(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Tipo de credito</Label>
                    <Select value={creditLoanType} onValueChange={setCreditLoanType}>
                      <SelectTrigger>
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
                  <div className="space-y-1.5">
                    <Label>Destino</Label>
                    <Input
                      value={creditDestino}
                      onChange={(e) => setCreditDestino(e.target.value)}
                      placeholder="Opcional"
                    />
                  </div>
                </div>
              )}

              {creditCalcError && (
                <Alert variant="destructive" className="border-red-200">
                  <AlertDescription>{creditCalcError}</AlertDescription>
                </Alert>
              )}

              {loadingCreditCalc ? (
                <p className="text-sm text-muted-foreground">Calculando cuota de la solicitud...</p>
              ) : simulationDraft ? (
                <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
                  <div className="rounded-2xl border border-border bg-muted/40 p-3">
                    <p className="text-xs text-muted-foreground">Monto</p>
                    <p className="truncate text-base font-bold tabular-nums text-foreground sm:text-lg">{fmt(simulationDraft.monto_solicitado)}</p>
                  </div>
                  <div className="rounded-2xl border border-border bg-muted/40 p-3">
                    <p className="text-xs text-muted-foreground">Plazo</p>
                    <p className="text-base font-bold tabular-nums text-foreground sm:text-lg">{simulationDraft.plazo_meses} meses</p>
                  </div>
                  <div className="rounded-2xl border border-border bg-muted/40 p-3">
                    <p className="text-xs text-muted-foreground">Frecuencia</p>
                    <p className="text-base font-bold text-foreground sm:text-lg">{simulationDraft.frecuencia}</p>
                  </div>
                  <div className="rounded-2xl border border-border bg-muted/40 p-3">
                    <p className="text-xs text-muted-foreground">Tasa</p>
                    <p className="text-base font-bold tabular-nums text-foreground sm:text-lg">{simulationDraft.tasa_interes.toFixed(2)}%</p>
                  </div>
                  <div className="rounded-2xl border border-border bg-muted/40 p-3">
                    <p className="text-xs text-muted-foreground">Tipo</p>
                    <p className="truncate text-base font-bold text-foreground sm:text-lg">{simulationDraft.tipo_credito}</p>
                  </div>
                  <div className="rounded-2xl border border-primary/30 bg-primary/15 p-3">
                    <p className="text-xs text-primary dark:text-foreground">Cuota</p>
                    <p className="truncate text-base font-extrabold tabular-nums text-primary dark:text-foreground sm:text-lg">{fmt(simulationDraft.calculation.cuotaReferencial)}</p>
                  </div>
                </div>
              ) : null}
            </CardContent>
          </Card>

          {formError && (
            <Alert variant="destructive" className="border-red-200">
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          )}
          {existingClientNotice && (
            <Alert className="rounded-2xl border-primary/30 bg-primary/10 text-primary dark:text-foreground">
              <AlertDescription>{existingClientNotice}</AlertDescription>
            </Alert>
          )}

          {step === 1 && (
            <Card className="osmo-card">
              <CardHeader>
                <CardTitle className="text-base sm:text-lg">Datos del Cliente</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Seleccionar cliente existente</Label>
                  <Select value={selectedClientId} onValueChange={applyClientFromProfile}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecciona un cliente para autocompletar (opcional)" />
                    </SelectTrigger>
                    <SelectContent>
                      {clientOptions.map((opt) => (
                        <SelectItem key={opt.id} value={String(opt.id)}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Identificacion</Label>
                  <Input value={form.cliente.identificacion} onBlur={checkExisting} onChange={(e) => setClient("identificacion", e.target.value)} />
                  {err(fieldErrors, "cliente.identificacion")}
                </div>
                <div className="space-y-1.5">
                  <Label>Tipo ID</Label>
                  <Select value={form.cliente.tipo_identificacion} onValueChange={(v) => setClient("tipo_identificacion", v)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {idTypeOptions.map((item) => (
                        <SelectItem key={item.codigo} value={item.codigo}>
                          {item.nombre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Nombres</Label>
                  <Input value={form.cliente.nombres} onChange={(e) => setClient("nombres", e.target.value)} />
                  {err(fieldErrors, "cliente.nombres")}
                </div>
                <div className="space-y-1.5">
                  <Label>Apellidos</Label>
                  <Input value={form.cliente.apellidos} onChange={(e) => setClient("apellidos", e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Telefono 1</Label>
                  <Input value={form.cliente.telefono_1} onChange={(e) => setClient("telefono_1", e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Telefono 2</Label>
                  <Input value={form.cliente.telefono_2} onChange={(e) => setClient("telefono_2", e.target.value)} />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Email</Label>
                  <Input type="email" value={form.cliente.email} onBlur={checkExisting} onChange={(e) => setClient("email", e.target.value)} />
                  {err(fieldErrors, "cliente.email")}
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Direccion</Label>
                  <Input value={form.cliente.direccion} onChange={(e) => setClient("direccion", e.target.value)} />
                </div>
                {checking && <p className="text-xs text-gray-500 sm:col-span-2">Validando cliente existente...</p>}
              </CardContent>
            </Card>
          )}

          {step === 2 && (
            <Card className="osmo-card">
              <CardHeader>
                <CardTitle className="text-base sm:text-lg">Perfil</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Actividad economica</Label>
                  <Input value={form.perfil.actividadEconomica} onChange={(e) => setPerfil("actividadEconomica", e.target.value)} />
                  {err(fieldErrors, "perfil.actividadEconomica")}
                </div>
                <div className="space-y-1.5">
                  <Label>Lugar de trabajo</Label>
                  <Input value={form.perfil.lugarTrabajo} onChange={(e) => setPerfil("lugarTrabajo", e.target.value)} />
                  {err(fieldErrors, "perfil.lugarTrabajo")}
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Antiguedad</Label>
                  <Input value={form.perfil.antiguedadLaboral} onChange={(e) => setPerfil("antiguedadLaboral", e.target.value)} />
                  {err(fieldErrors, "perfil.antiguedadLaboral")}
                </div>
                <div className="space-y-1.5">
                  <Label>Referencia 1 - Nombre</Label>
                  <Input value={form.referencias[0].nombre} onChange={(e) => setForm((p) => ({ ...p, referencias: p.referencias.map((x, i) => (i === 0 ? { ...x, nombre: e.target.value } : x)) }))} />
                  {err(fieldErrors, "referencias.r1")}
                </div>
                <div className="space-y-1.5">
                  <Label>Referencia 1 - Telefono</Label>
                  <Input value={form.referencias[0].telefono} onChange={(e) => setForm((p) => ({ ...p, referencias: p.referencias.map((x, i) => (i === 0 ? { ...x, telefono: e.target.value } : x)) }))} />
                </div>
                <div className="space-y-1.5">
                  <Label>Referencia 2 - Nombre</Label>
                  <Input value={form.referencias[1].nombre} onChange={(e) => setForm((p) => ({ ...p, referencias: p.referencias.map((x, i) => (i === 1 ? { ...x, nombre: e.target.value } : x)) }))} />
                  {err(fieldErrors, "referencias.r2")}
                </div>
                <div className="space-y-1.5">
                  <Label>Referencia 2 - Telefono</Label>
                  <Input value={form.referencias[1].telefono} onChange={(e) => setForm((p) => ({ ...p, referencias: p.referencias.map((x, i) => (i === 1 ? { ...x, telefono: e.target.value } : x)) }))} />
                </div>
              </CardContent>
            </Card>
          )}

          {step === 3 && (
            <Card className="osmo-card">
              <CardHeader>
                <CardTitle className="text-base sm:text-lg">Capacidad de Pago</CardTitle>
                <CardDescription>Calculo en vivo de ingreso neto y disponibilidad final</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div className="space-y-1.5">
                  <Label>Salario Bruto</Label>
                  <Input type="number" min="0" value={form.analisis.salarioBruto} onChange={(e) => setAnalisis("salarioBruto", e.target.value)} />
                  {err(fieldErrors, "analisis.salarioBruto")}
                </div>
                <div className="space-y-1.5">
                  <Label>INSS</Label>
                  <Input type="number" min="0" value={form.analisis.deduccionInss} onChange={(e) => setAnalisis("deduccionInss", e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>IR</Label>
                  <Input type="number" min="0" value={form.analisis.deduccionIr} onChange={(e) => setAnalisis("deduccionIr", e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Egreso Familiar - Alquiler</Label>
                  <Input type="number" min="0" value={form.analisis.egresoAlquiler} onChange={(e) => setAnalisis("egresoAlquiler", e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Egreso Familiar - Servicios</Label>
                  <Input type="number" min="0" value={form.analisis.egresoServicios} onChange={(e) => setAnalisis("egresoServicios", e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Egreso Familiar - Alimentacion</Label>
                  <Input type="number" min="0" value={form.analisis.egresoAlimentacion} onChange={(e) => setAnalisis("egresoAlimentacion", e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Ingreso Neto</Label>
                  <Input readOnly value={ingresoNeto.toFixed(2)} className="bg-muted/40" />
                </div>
                <div className="space-y-1.5">
                  <Label>Disponibilidad Final</Label>
                  <Input readOnly value={disponibilidadFinal.toFixed(2)} className={disponibilidadFinal < 0 ? "bg-rose-500/15 text-rose-600 dark:text-rose-400" : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"} />
                </div>
              </CardContent>
            </Card>
          )}

          {step === 4 && (
            <Card className="osmo-card">
              <CardHeader>
                <CardTitle className="text-base sm:text-lg">Garantias</CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label>Garantias</Label>
                    <Button
                      type="button"
                      variant="outline"
                      className="border-gray-300"
                      onClick={() => setForm((p) => ({ ...p, garantias: [...p.garantias, { descripcion: "", valorEstimado: 0 }] }))}
                    >
                      Agregar garantia
                    </Button>
                  </div>
                  <div className="rounded-md border border-gray-200">
                    <Table className="min-w-[420px]">
                      <TableHeader>
                        <TableRow>
                          <TableHead>Descripcion</TableHead>
                          <TableHead>Valor ({company?.moneda_codigo || "NIO"})</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {form.garantias.map((g, i) => (
                          <TableRow key={`g-${i}`}>
                            <TableCell>
                              <Input
                                value={g.descripcion}
                                onChange={(e) =>
                                  setForm((p) => ({
                                    ...p,
                                    garantias: p.garantias.map((x, ix) => (ix === i ? { ...x, descripcion: e.target.value } : x)),
                                  }))
                                }
                              />
                            </TableCell>
                            <TableCell>
                              <Input
                                type="number"
                                min="0"
                                value={g.valorEstimado}
                                onChange={(e) =>
                                  setForm((p) => ({
                                    ...p,
                                    garantias: p.garantias.map((x, ix) => (ix === i ? { ...x, valorEstimado: Math.max(0, Number(e.target.value) || 0) } : x)),
                                  }))
                                }
                              />
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>Observaciones</Label>
                  <Textarea rows={4} value={form.observaciones} onChange={(e) => setForm((p) => ({ ...p, observaciones: e.target.value }))} />
                </div>
              </CardContent>
            </Card>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button
              variant="outline"
              className="rounded-full border-border px-5"
              onClick={step === 1 ? () => navigate("/requests") : () => setStep((s) => prevStep(s))}
            >
              {step === 1 ? "Volver a Bandeja" : "Anterior"}
            </Button>
            {step < 4 ? (
              <Button
                className="osmo-glow rounded-full bg-primary px-6 font-bold text-primary-foreground hover:bg-primary/90"
                disabled={!simulationDraft || loadingCreditCalc}
                onClick={async () => {
                  if (!validateStep(step)) {
                    return toast({ title: "Datos incompletos", description: "Completa los campos obligatorios", variant: "destructive" });
                  }
                  if (step === 1) await checkExisting();
                  setStep((s) => nextStep(s));
                }}
              >
                Siguiente
              </Button>
            ) : (
              <Button
                className="osmo-glow rounded-full bg-primary px-6 font-bold text-primary-foreground hover:bg-primary/90"
                onClick={submitFivesa}
                disabled={!simulationDraft || loadingCreditCalc || saving}
              >
                {saving ? "Guardando..." : "Guardar Solicitud"}
              </Button>
            )}
          </div>
        </div>
      </AppLayout>
    );
  }

  if (isAuthorizationMode && !canAuthorize) {
    return (
      <AppLayout title="Autorizaciones" subtitle="Acceso segun rol">
        <Card className="osmo-card">
          <CardHeader>
            <CardTitle>Acceso restringido</CardTitle>
            <CardDescription>
              Solo los usuarios con rol Administrador o Supervisor pueden aprobar o rechazar solicitudes.
            </CardDescription>
          </CardHeader>
        </Card>
      </AppLayout>
    );
  }

  return (
    <AppLayout
      title={isAuthorizationMode ? "Autorizaciones" : "Bandeja de Solicitudes"}
      subtitle={
        isAuthorizationMode
          ? "Revision y aprobacion de creditos segun rol"
          : "Consulta y seguimiento de solicitudes registradas"
      }
    >
      <div className="space-y-6">
        <Card className="osmo-card">
          <CardContent className="p-4">
            <div className="flex flex-col gap-3 md:flex-row">
              <Input
                placeholder="Buscar por codigo, cliente, email o tipo"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="rounded-full"
              />
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-full rounded-full md:w-56">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {statusOptions.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button variant="outline" className="rounded-full border-border" onClick={loadLoans} disabled={loading}>
                {loading ? "Actualizando..." : "Actualizar"}
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="osmo-card">
          <CardHeader>
            <CardTitle className="text-base sm:text-lg">
              {isAuthorizationMode ? `Solicitudes por autorizar (${filteredRows.length})` : `Solicitudes (${filteredRows.length})`}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {/* Vista Móvil: Tarjetas estilo Osmo */}
            <div className="space-y-3 md:hidden">
              {filteredRows.map((l) => (
                <div key={l.id} className="rounded-2xl border border-border bg-muted/40 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-foreground">{l.cliente_nombre}</p>
                      <p className="font-mono text-xs text-muted-foreground">{l.codigo} · {l.tipo_credito}</p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        l.estado === "APROBADO" || l.estado === "COMPLETADO"
                          ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                          : l.estado === "RECHAZADO"
                            ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                            : "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                      }`}
                    >
                      {l.estado}
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border pt-2.5 text-xs">
                    <div>
                      <span className="text-muted-foreground">Monto: </span>
                      <strong className="tabular-nums">{fmt(l.monto_solicitado)}</strong>
                    </div>
                    <div className="text-right">
                      <span className="text-muted-foreground">Cuota: </span>
                      <strong className="tabular-nums text-primary dark:text-foreground">{fmt(l.cuota_referencial ?? 0)}</strong>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1 rounded-full border-border"
                      onClick={() => {
                        setSelectedLoan(l);
                        setShowDetailsDialog(true);
                      }}
                    >
                      Ver
                    </Button>
                    {isAuthorizationMode && canAuthorize && l.estado === "PENDIENTE" && (
                      <>
                        <Button
                          size="sm"
                          className="flex-1 rounded-full bg-primary text-primary-foreground hover:bg-primary/90"
                          onClick={() => {
                            setSelectedLoan(l);
                            setShowApprovalDialog(true);
                          }}
                        >
                          Aprobar
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          className="flex-1 rounded-full"
                          onClick={() => {
                            setSelectedLoan(l);
                            setShowRejectionDialog(true);
                          }}
                        >
                          Rechazar
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              ))}
              {!loading && filteredRows.length === 0 && (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  {isAuthorizationMode ? "No hay solicitudes pendientes por autorizar." : "No hay resultados para los filtros actuales."}
                </p>
              )}
            </div>

            {/* Vista Desktop */}
            <div className="hidden overflow-x-auto rounded-2xl border border-border md:block">
              <Table className="min-w-[860px]">
                <TableHeader>
                  <TableRow className="border-border">
                    <TableHead>Codigo</TableHead>
                    <TableHead>Cliente</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead className="text-right">Monto</TableHead>
                    <TableHead className="text-right">Tasa</TableHead>
                    <TableHead className="text-right">Plazo</TableHead>
                    <TableHead className="text-right">Cuota</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead>Fecha</TableHead>
                    <TableHead className="text-right">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRows.map((l) => (
                    <TableRow key={l.id} className="border-border tabular-nums">
                      <TableCell className="whitespace-nowrap font-mono text-xs font-semibold">{l.codigo}</TableCell>
                      <TableCell>
                        <div className="text-sm">
                          <p className="font-semibold">{l.cliente_nombre}</p>
                          <p className="text-xs text-muted-foreground">{l.cliente_email || "-"}</p>
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">{l.tipo_credito}</TableCell>
                      <TableCell className="whitespace-nowrap text-right font-semibold">{fmt(l.monto_solicitado)}</TableCell>
                      <TableCell className="whitespace-nowrap text-right">{l.tasa_interes.toFixed(2)}%</TableCell>
                      <TableCell className="whitespace-nowrap text-right">{l.plazo_meses}</TableCell>
                      <TableCell className="whitespace-nowrap text-right font-semibold text-primary dark:text-foreground">{fmt(l.cuota_referencial ?? 0)}</TableCell>
                      <TableCell className="whitespace-nowrap">
                        <span
                          className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                            l.estado === "APROBADO" || l.estado === "COMPLETADO"
                              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                              : l.estado === "RECHAZADO"
                                ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                                : "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                          }`}
                        >
                          {l.estado}
                        </span>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-muted-foreground">
                        {new Date(l.fecha_solicitud).toLocaleDateString(dateLocale)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right">
                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            className="rounded-full border-border"
                            onClick={() => {
                              setSelectedLoan(l);
                              setShowDetailsDialog(true);
                            }}
                          >
                            Ver
                          </Button>
                          {isAuthorizationMode && canAuthorize && l.estado === "PENDIENTE" && (
                            <>
                              <Button
                                size="sm"
                                className="rounded-full bg-primary text-primary-foreground hover:bg-primary/90"
                                onClick={() => {
                                  setSelectedLoan(l);
                                  setShowApprovalDialog(true);
                                }}
                              >
                                Aprobar
                              </Button>
                              <Button
                                size="sm"
                                variant="destructive"
                                className="rounded-full"
                                onClick={() => {
                                  setSelectedLoan(l);
                                  setShowRejectionDialog(true);
                                }}
                              >
                                Rechazar
                              </Button>
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  {!loading && filteredRows.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={10} className="text-center text-muted-foreground">
                        {isAuthorizationMode ? "No hay solicitudes pendientes por autorizar." : "No hay resultados para los filtros actuales."}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>

      <Dialog open={showDetailsDialog} onOpenChange={setShowDetailsDialog}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Detalle de solicitud</DialogTitle>
          </DialogHeader>
          {selectedLoan && (
            <div className="grid gap-3 text-sm sm:grid-cols-2">
              <div><Label>Codigo</Label><p>{selectedLoan.codigo}</p></div>
              <div><Label>Estado</Label><p>{selectedLoan.estado}</p></div>
              <div><Label>Cliente</Label><p>{selectedLoan.cliente_nombre}</p></div>
              <div><Label>Email</Label><p>{selectedLoan.cliente_email || "-"}</p></div>
              <div><Label>Monto</Label><p>{fmt(selectedLoan.monto_solicitado)}</p></div>
              <div><Label>Cuota referencial</Label><p>{fmt(selectedLoan.cuota_referencial ?? 0)}</p></div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={showApprovalDialog} onOpenChange={setShowApprovalDialog}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Aprobar solicitud</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">Se aprobara la solicitud {selectedLoan?.codigo}.</p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={() => setShowApprovalDialog(false)}>Cancelar</Button>
              <Button
                className="osmo-glow rounded-full bg-primary font-bold text-primary-foreground hover:bg-primary/90"
                onClick={async () => {
                  if (!selectedLoan) return;
                  try {
                    await approveLoan(selectedLoan.id, {});
                    setShowApprovalDialog(false);
                    toast({ title: "Solicitud aprobada" });
                    await loadLoans();
                  } catch {
                    toast({ title: "Error", description: "No se pudo aprobar", variant: "destructive" });
                  }
                }}
              >
                Confirmar aprobacion
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showRejectionDialog} onOpenChange={setShowRejectionDialog}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Rechazar solicitud</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="reason">Motivo</Label>
              <Textarea id="reason" value={rejectionReason} onChange={(e) => setRejectionReason(e.target.value)} rows={4} />
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={() => setShowRejectionDialog(false)}>Cancelar</Button>
              <Button
                variant="destructive"
                disabled={!rejectionReason.trim()}
                onClick={async () => {
                  if (!selectedLoan) return;
                  try {
                    await rejectLoan(selectedLoan.id, { rejectionReason });
                    setShowRejectionDialog(false);
                    setRejectionReason("");
                    toast({ title: "Solicitud rechazada" });
                    await loadLoans();
                  } catch {
                    toast({ title: "Error", description: "No se pudo rechazar", variant: "destructive" });
                  }
                }}
              >
                Confirmar rechazo
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
};

export default Requests;
