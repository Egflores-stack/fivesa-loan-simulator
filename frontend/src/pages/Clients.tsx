import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Pencil, Plus, Search, User } from "lucide-react";
import AppLayout from "@/components/AppLayout";
import { useAuth } from "@/hooks/useAuth";
import { formatCompanyCurrency } from "@/lib/companyApi";
import { ApiRequestError, createClient, getClientById, getClients, updateClient } from "@/lib/dashboardApi";
import { toast } from "@/hooks/use-toast";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Client = {
  id: number;
  identificacion: string;
  tipo_identificacion?: string;
  nombres: string;
  apellidos: string;
  email?: string;
  telefono?: string;
  telefono_1?: string;
  telefono_2?: string;
  ingreso_mensual?: number;
  full_name?: string;
  direccion?: string;
  ocupacion?: string;
  actividad_economica?: string;
  lugar_trabajo?: string;
  antiguedad_laboral?: string;
  salario_bruto?: number;
  inss?: number;
  ir?: number;
  egreso_alquiler?: number;
  egreso_servicios?: number;
  egreso_alimentacion?: number;
  garantia_descripcion?: string;
  referencia_1_nombre?: string;
  referencia_1_telefono?: string;
  referencia_2_nombre?: string;
  referencia_2_telefono?: string;
};

type ClientLoan = {
  id: number;
  codigo?: string;
  monto_solicitado?: number;
  tipo_credito?: string;
  estado?: string;
  fecha_solicitud?: string;
};

type FormTab = "datos" | "laboral" | "finanzas" | "garantias";

const initialForm = {
  tipo_identificacion: "DNI",
  identificacion: "",
  nombres: "",
  apellidos: "",
  email: "",
  telefono_1: "",
  telefono_2: "",
  actividad_economica: "",
  lugar_trabajo: "",
  antiguedad_laboral: "",
  salario_bruto: "",
  inss: "",
  ir: "",
  egreso_alquiler: "",
  egreso_servicios: "",
  egreso_alimentacion: "",
  garantia_descripcion: "",
  referencia_1_nombre: "",
  referencia_1_telefono: "",
  referencia_2_nombre: "",
  referencia_2_telefono: "",
  direccion: "",
};

const getClientDisplayName = (client: Client) =>
  client.full_name || `${client.nombres} ${client.apellidos === "." ? "" : client.apellidos}`.trim();

const getInitials = (name: string) => {
  const parts = String(name || "CL").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "CL";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const Clients = () => {
  const { company, activeCompanyId, catalogs } = useAuth();
  const [clients, setClients] = useState<Client[]>([]);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [selectedClientLoans, setSelectedClientLoans] = useState<ClientLoan[]>([]);
  const [editingClientId, setEditingClientId] = useState<number | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<FormTab>("datos");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState(initialForm);
  const [formError, setFormError] = useState("");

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

  const loadClientProfile = useCallback(async (clientId: number) => {
    try {
      const response = await getClientById(clientId);
      setSelectedClient(response.client || null);
      setSelectedClientLoans(response.loans || []);
    } catch {
      toast({
        title: "Error",
        description: "No se pudo cargar la ficha del cliente",
        variant: "destructive",
      });
    }
  }, []);

  const loadClients = useCallback(async () => {
    try {
      setLoading(true);
      const response = await getClients();
      const list: Client[] = response.clients || [];
      setClients(list);
      if (list.length > 0) {
        setSelectedClient((prev) => {
          if (prev && list.some((c) => c.id === prev.id)) return prev;
          void loadClientProfile(list[0].id);
          return list[0];
        });
      }
    } catch {
      toast({
        title: "Error",
        description: "No se pudo cargar la lista de perfiles",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [loadClientProfile]);

  useEffect(() => {
    setSelectedClient(null);
    setSelectedClientLoans([]);
    setEditingClientId(null);
    setForm(initialForm);
    loadClients();
  }, [loadClients, activeCompanyId]);

  const openNewClientModal = () => {
    setEditingClientId(null);
    setForm(initialForm);
    setFormError("");
    setModalTab("datos");
    setModalOpen(true);
  };

  const startEditingClient = async (client: Client) => {
    let fullClient = client;
    try {
      const response = await getClientById(client.id);
      if (response.client) {
        fullClient = response.client;
        setSelectedClient(response.client);
        setSelectedClientLoans(response.loans || []);
      }
    } catch {
      // fallback to list record
    }

    setEditingClientId(fullClient.id);
    setFormError("");
    setModalTab("datos");
    setForm({
      tipo_identificacion: fullClient.tipo_identificacion || "DNI",
      identificacion: fullClient.identificacion || "",
      nombres: fullClient.nombres || "",
      apellidos: fullClient.apellidos === "." ? "" : fullClient.apellidos || "",
      email: fullClient.email || "",
      telefono_1: fullClient.telefono_1 || fullClient.telefono || "",
      telefono_2: fullClient.telefono_2 || "",
      actividad_economica: fullClient.actividad_economica || fullClient.ocupacion || "",
      lugar_trabajo: fullClient.lugar_trabajo || "",
      antiguedad_laboral: fullClient.antiguedad_laboral || "",
      salario_bruto:
        fullClient.salario_bruto !== undefined && fullClient.salario_bruto !== null
          ? String(fullClient.salario_bruto)
          : fullClient.ingreso_mensual !== undefined && fullClient.ingreso_mensual !== null
            ? String(fullClient.ingreso_mensual)
            : "",
      inss: fullClient.inss !== undefined && fullClient.inss !== null ? String(fullClient.inss) : "",
      ir: fullClient.ir !== undefined && fullClient.ir !== null ? String(fullClient.ir) : "",
      egreso_alquiler:
        fullClient.egreso_alquiler !== undefined && fullClient.egreso_alquiler !== null
          ? String(fullClient.egreso_alquiler)
          : "",
      egreso_servicios:
        fullClient.egreso_servicios !== undefined && fullClient.egreso_servicios !== null
          ? String(fullClient.egreso_servicios)
          : "",
      egreso_alimentacion:
        fullClient.egreso_alimentacion !== undefined && fullClient.egreso_alimentacion !== null
          ? String(fullClient.egreso_alimentacion)
          : "",
      garantia_descripcion: fullClient.garantia_descripcion || "",
      referencia_1_nombre: fullClient.referencia_1_nombre || "",
      referencia_1_telefono: fullClient.referencia_1_telefono || "",
      referencia_2_nombre: fullClient.referencia_2_nombre || "",
      referencia_2_telefono: fullClient.referencia_2_telefono || "",
      direccion: fullClient.direccion || "",
    });
    setModalOpen(true);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");
    if (!form.identificacion.trim() || !form.nombres.trim()) {
      setModalTab("datos");
      setFormError("La identificacion y los nombres son obligatorios.");
      return;
    }

    const payload = {
      tipo_identificacion: form.tipo_identificacion || "DNI",
      identificacion: form.identificacion.trim(),
      nombres: form.nombres.trim(),
      apellidos: form.apellidos.trim(),
      email: form.email.trim() || null,
      telefono: form.telefono_1.trim() || null,
      direccion: form.direccion.trim() || null,
      ocupacion: form.actividad_economica.trim() || null,
      ingreso_mensual: form.salario_bruto ? Number(form.salario_bruto) : null,
      fivesa_profile: {
        telefono_1: form.telefono_1.trim() || null,
        telefono_2: form.telefono_2.trim() || null,
        actividad_economica: form.actividad_economica.trim() || null,
        lugar_trabajo: form.lugar_trabajo.trim() || null,
        antiguedad_laboral: form.antiguedad_laboral.trim() || null,
        salario_bruto: form.salario_bruto ? Number(form.salario_bruto) : null,
        inss: form.inss ? Number(form.inss) : null,
        ir: form.ir ? Number(form.ir) : null,
        egreso_alquiler: form.egreso_alquiler ? Number(form.egreso_alquiler) : null,
        egreso_servicios: form.egreso_servicios ? Number(form.egreso_servicios) : null,
        egreso_alimentacion: form.egreso_alimentacion ? Number(form.egreso_alimentacion) : null,
        garantia_descripcion: form.garantia_descripcion.trim() || null,
        referencia_1_nombre: form.referencia_1_nombre.trim() || null,
        referencia_1_telefono: form.referencia_1_telefono.trim() || null,
        referencia_2_nombre: form.referencia_2_nombre.trim() || null,
        referencia_2_telefono: form.referencia_2_telefono.trim() || null,
        direccion: form.direccion.trim() || null,
      },
    };

    try {
      setSaving(true);
      if (editingClientId) {
        const updated = await updateClient(editingClientId, payload);
        toast({ title: "Perfil actualizado", description: "Los datos del cliente fueron actualizados." });
        await loadClients();
        await loadClientProfile(updated?.client?.id || editingClientId);
        setEditingClientId(null);
      } else {
        const created = await createClient(payload);
        toast({ title: "Perfil creado", description: "El perfil del cliente fue registrado correctamente." });
        await loadClients();
        if (created?.client?.id) {
          await loadClientProfile(created.client.id);
        }
      }
      setForm(initialForm);
      setModalOpen(false);
    } catch (error) {
      if (error instanceof ApiRequestError) {
        setFormError(error.message);
      }
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "No se pudo guardar el perfil.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter((client) => {
      const fullName = getClientDisplayName(client).toLowerCase();
      return (
        fullName.includes(q) ||
        client.identificacion?.toLowerCase().includes(q) ||
        client.email?.toLowerCase().includes(q)
      );
    });
  }, [clients, search]);

  const selectedGross = Number(selectedClient?.salario_bruto ?? selectedClient?.ingreso_mensual ?? 0);
  const selectedNet = Math.max(
    0,
    selectedGross - Number(selectedClient?.inss ?? 0) - Number(selectedClient?.ir ?? 0),
  );
  const selectedExpenses =
    Number(selectedClient?.egreso_alquiler ?? 0) +
    Number(selectedClient?.egreso_servicios ?? 0) +
    Number(selectedClient?.egreso_alimentacion ?? 0);
  const selectedAvailability = selectedNet - selectedExpenses;

  const modalTabs: Array<{ id: FormTab; label: string }> = [
    { id: "datos", label: "1. Datos Personales" },
    { id: "laboral", label: "2. Perfil Laboral" },
    { id: "finanzas", label: "3. Ingresos y Egresos" },
    { id: "garantias", label: "4. Garantias y Refs" },
  ];

  return (
    <AppLayout
      title="Perfil de Cliente"
      subtitle="Directorio completo, ficha 360° e historial crediticio"
    >
      <div className="space-y-6">
        {/* Barra superior de búsqueda + botón Nuevo Cliente */}
        <div className="osmo-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Buscar cliente por nombre, identificacion o email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="rounded-full pl-10"
            />
          </div>
          <div className="flex items-center justify-between gap-3 sm:justify-end">
            <span className="text-xs font-semibold text-muted-foreground">
              {filteredClients.length} perfil(es)
            </span>
            <Button
              type="button"
              onClick={openNewClientModal}
              className="osmo-glow rounded-full bg-primary px-5 font-bold text-primary-foreground hover:bg-primary/90"
            >
              <Plus className="mr-1.5 h-4 w-4" />
              Nuevo Cliente
            </Button>
          </div>
        </div>

        {/* Ficha 360° Horizontal (Ancho completo, estilo limpio) */}
        {selectedClient ? (
          <div className="osmo-hero rounded-3xl p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex min-w-0 items-center gap-3.5">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary text-base font-extrabold text-primary-foreground">
                  {getInitials(getClientDisplayName(selectedClient))}
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-lg font-extrabold text-foreground sm:text-xl">
                    {getClientDisplayName(selectedClient)}
                  </h2>
                  <p className="truncate text-xs text-muted-foreground">
                    {selectedClient.identificacion} · {selectedClient.telefono_1 || selectedClient.telefono || "Sin telefono"} · {selectedClient.email || "Sin correo"}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => startEditingClient(selectedClient)}
                className="rounded-full border-border px-4 font-bold"
              >
                <Pencil className="mr-1.5 h-3.5 w-3.5" />
                Editar perfil
              </Button>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 text-xs lg:grid-cols-4">
              <div className="rounded-2xl border border-border bg-muted/40 p-3">
                <p className="text-muted-foreground">Salario Bruto</p>
                <p className="mt-0.5 truncate text-sm font-extrabold tabular-nums text-foreground sm:text-base">
                  {fmt(selectedGross)}
                </p>
              </div>
              <div className="rounded-2xl border border-border bg-muted/40 p-3">
                <p className="text-muted-foreground">Ingreso Neto</p>
                <p className="mt-0.5 truncate text-sm font-extrabold tabular-nums text-foreground sm:text-base">
                  {fmt(selectedNet)}
                </p>
              </div>
              <div className="rounded-2xl border border-border bg-muted/40 p-3">
                <p className="text-muted-foreground">Disponibilidad</p>
                <p
                  className={`mt-0.5 truncate text-sm font-extrabold tabular-nums sm:text-base ${
                    selectedAvailability < 0 ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"
                  }`}
                >
                  {fmt(selectedAvailability)}
                </p>
              </div>
              <div className="rounded-2xl border border-border bg-muted/40 p-3">
                <p className="text-muted-foreground">Actividad Economica</p>
                <p className="mt-0.5 truncate text-xs font-bold text-foreground sm:text-sm">
                  {selectedClient.actividad_economica || selectedClient.ocupacion || "-"}
                </p>
              </div>
            </div>

            {/* Historial crediticio compacto dentro de la ficha */}
            <div className="mt-4 rounded-2xl border border-border bg-muted/30 p-4">
              <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Historial crediticio ({selectedClientLoans.length})
              </p>
              {selectedClientLoans.length === 0 ? (
                <p className="text-xs text-muted-foreground">Sin creditos registrados para este cliente.</p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {selectedClientLoans.map((loan) => (
                    <div
                      key={loan.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-mono font-bold text-foreground">
                          {loan.codigo || `#${loan.id}`}
                        </p>
                        <p className="truncate text-[11px] text-muted-foreground">
                          {loan.tipo_credito || "-"} ·{" "}
                          {loan.fecha_solicitud
                            ? new Date(loan.fecha_solicitud).toLocaleDateString(dateLocale)
                            : "-"}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="font-bold tabular-nums text-foreground">
                          {fmt(Number(loan.monto_solicitado || 0))}
                        </p>
                        <span className="text-[10px] font-bold text-muted-foreground">
                          {loan.estado || "-"}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="osmo-card flex flex-col items-center justify-center gap-2 p-8 text-center">
            <User className="h-8 w-8 text-muted-foreground" />
            <p className="text-sm font-semibold text-foreground">Selecciona un cliente para ver su ficha</p>
            <p className="text-xs text-muted-foreground">
              O crea un nuevo perfil con el boton "+ Nuevo Cliente".
            </p>
          </div>
        )}

        {/* Directorio de Clientes (Ancho completo, nada apretado ni diagonal) */}
        <div className="osmo-card p-5 sm:p-6">
          <h3 className="mb-4 text-base font-bold text-foreground">
            Directorio de clientes
          </h3>

          {!loading && filteredClients.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Sin perfiles para mostrar.
            </p>
          ) : (
            <div className="space-y-2.5">
              {filteredClients.map((client) => {
                const displayName = getClientDisplayName(client);
                const isSelected = selectedClient?.id === client.id;
                return (
                  <div
                    key={client.id}
                    onClick={() => loadClientProfile(client.id)}
                    className={`flex cursor-pointer flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 transition ${
                      isSelected
                        ? "border-primary bg-primary/10"
                        : "border-transparent bg-muted/40 hover:bg-muted/70"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-extrabold text-primary-foreground">
                        {getInitials(displayName)}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-foreground">{displayName}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {client.identificacion} · {client.telefono || "Sin tel"} · {client.email || "Sin correo"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <p className="text-xs font-extrabold tabular-nums text-foreground">
                          {fmt(Number(client.ingreso_mensual || 0))}
                        </p>
                        <p className="text-[11px] text-muted-foreground">Ingreso mensual</p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="rounded-full border-border"
                        onClick={(e) => {
                          e.stopPropagation();
                          void startEditingClient(client);
                        }}
                      >
                        Editar
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Modal de Alta / Edición en 4 pestañas horizontales */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto rounded-3xl border-border bg-card">
          <DialogHeader>
            <DialogTitle className="text-lg font-extrabold">
              {editingClientId ? "Editar perfil de cliente" : "Nuevo perfil de cliente"}
            </DialogTitle>
          </DialogHeader>

          {formError && (
            <Alert variant="destructive" className="rounded-2xl">
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          )}

          {/* Pestañas horizontales */}
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {modalTabs.map((tab) => {
              const active = modalTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setModalTab(tab.id)}
                  className={`whitespace-nowrap rounded-full px-3.5 py-2 text-xs font-bold transition ${
                    active
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "bg-muted/60 text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {modalTab === "datos" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Tipo de Identificacion</Label>
                  <Select
                    value={form.tipo_identificacion}
                    onValueChange={(value) => setForm((p) => ({ ...p, tipo_identificacion: value }))}
                  >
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
                  <Label>Identificacion *</Label>
                  <Input
                    required
                    value={form.identificacion}
                    onChange={(e) => setForm((p) => ({ ...p, identificacion: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Nombres *</Label>
                  <Input
                    required
                    value={form.nombres}
                    onChange={(e) => setForm((p) => ({ ...p, nombres: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Apellidos</Label>
                  <Input
                    value={form.apellidos}
                    onChange={(e) => setForm((p) => ({ ...p, apellidos: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Telefono 1</Label>
                  <Input
                    value={form.telefono_1}
                    onChange={(e) => setForm((p) => ({ ...p, telefono_1: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Telefono 2</Label>
                  <Input
                    value={form.telefono_2}
                    onChange={(e) => setForm((p) => ({ ...p, telefono_2: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Email</Label>
                  <Input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Direccion</Label>
                  <Input
                    value={form.direccion}
                    onChange={(e) => setForm((p) => ({ ...p, direccion: e.target.value }))}
                  />
                </div>
              </div>
            )}

            {modalTab === "laboral" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Actividad Economica</Label>
                  <Input
                    value={form.actividad_economica}
                    onChange={(e) => setForm((p) => ({ ...p, actividad_economica: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Lugar de Trabajo</Label>
                  <Input
                    value={form.lugar_trabajo}
                    onChange={(e) => setForm((p) => ({ ...p, lugar_trabajo: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Antiguedad Laboral</Label>
                  <Input
                    value={form.antiguedad_laboral}
                    onChange={(e) => setForm((p) => ({ ...p, antiguedad_laboral: e.target.value }))}
                  />
                </div>
              </div>
            )}

            {modalTab === "finanzas" && (
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label>Salario Bruto</Label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.salario_bruto}
                    onChange={(e) => setForm((p) => ({ ...p, salario_bruto: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>INSS</Label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.inss}
                    onChange={(e) => setForm((p) => ({ ...p, inss: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>IR</Label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.ir}
                    onChange={(e) => setForm((p) => ({ ...p, ir: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Egreso Alquiler</Label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.egreso_alquiler}
                    onChange={(e) => setForm((p) => ({ ...p, egreso_alquiler: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Egreso Servicios</Label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.egreso_servicios}
                    onChange={(e) => setForm((p) => ({ ...p, egreso_servicios: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Egreso Alimentacion</Label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.egreso_alimentacion}
                    onChange={(e) => setForm((p) => ({ ...p, egreso_alimentacion: e.target.value }))}
                  />
                </div>
              </div>
            )}

            {modalTab === "garantias" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Garantia (Descripcion)</Label>
                  <Input
                    value={form.garantia_descripcion}
                    onChange={(e) => setForm((p) => ({ ...p, garantia_descripcion: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Referencia 1 Nombre</Label>
                  <Input
                    value={form.referencia_1_nombre}
                    onChange={(e) => setForm((p) => ({ ...p, referencia_1_nombre: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Referencia 1 Telefono</Label>
                  <Input
                    value={form.referencia_1_telefono}
                    onChange={(e) => setForm((p) => ({ ...p, referencia_1_telefono: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Referencia 2 Nombre</Label>
                  <Input
                    value={form.referencia_2_nombre}
                    onChange={(e) => setForm((p) => ({ ...p, referencia_2_nombre: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Referencia 2 Telefono</Label>
                  <Input
                    value={form.referencia_2_telefono}
                    onChange={(e) => setForm((p) => ({ ...p, referencia_2_telefono: e.target.value }))}
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
              <Button
                type="button"
                variant="outline"
                className="rounded-full border-border"
                onClick={() => setModalOpen(false)}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={saving}
                className="osmo-glow rounded-full bg-primary px-6 font-bold text-primary-foreground hover:bg-primary/90"
              >
                {saving ? "Guardando..." : editingClientId ? "Actualizar perfil" : "Guardar perfil"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
};

export default Clients;
