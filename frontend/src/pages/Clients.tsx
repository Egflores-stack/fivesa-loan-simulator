import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import AppLayout from "@/components/AppLayout";
import { useAuth } from "@/hooks/useAuth";
import { formatCompanyCurrency } from "@/lib/companyApi";
import { ApiRequestError, createClient, getClientById, getClients, updateClient } from "@/lib/dashboardApi";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";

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

const Clients = () => {
  const { company, activeCompanyId, catalogs } = useAuth();
  const [clients, setClients] = useState<Client[]>([]);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [selectedClientLoans, setSelectedClientLoans] = useState<ClientLoan[]>([]);
  const [editingClientId, setEditingClientId] = useState<number | null>(null);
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

  const loadClients = useCallback(async () => {
    try {
      setLoading(true);
      const response = await getClients();
      setClients(response.clients || []);
    } catch {
      toast({
        title: "Error",
        description: "No se pudo cargar la lista de perfiles",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  const loadClientProfile = async (clientId: number) => {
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
  };

  useEffect(() => {
    setSelectedClient(null);
    setSelectedClientLoans([]);
    setEditingClientId(null);
    setForm(initialForm);
    loadClients();
  }, [loadClients, activeCompanyId]);

  const startEditingClient = (client: Client) => {
    setEditingClientId(client.id);
    setFormError("");
    setForm({
      tipo_identificacion: client.tipo_identificacion || "DNI",
      identificacion: client.identificacion || "",
      nombres: client.nombres || "",
      apellidos: client.apellidos === "." ? "" : client.apellidos || "",
      email: client.email || "",
      telefono_1: client.telefono_1 || client.telefono || "",
      telefono_2: client.telefono_2 || "",
      actividad_economica: client.actividad_economica || client.ocupacion || "",
      lugar_trabajo: client.lugar_trabajo || "",
      antiguedad_laboral: client.antiguedad_laboral || "",
      salario_bruto: client.salario_bruto !== undefined && client.salario_bruto !== null
        ? String(client.salario_bruto)
        : client.ingreso_mensual !== undefined && client.ingreso_mensual !== null
          ? String(client.ingreso_mensual)
          : "",
      inss: client.inss !== undefined && client.inss !== null ? String(client.inss) : "",
      ir: client.ir !== undefined && client.ir !== null ? String(client.ir) : "",
      egreso_alquiler: client.egreso_alquiler !== undefined && client.egreso_alquiler !== null ? String(client.egreso_alquiler) : "",
      egreso_servicios: client.egreso_servicios !== undefined && client.egreso_servicios !== null ? String(client.egreso_servicios) : "",
      egreso_alimentacion: client.egreso_alimentacion !== undefined && client.egreso_alimentacion !== null ? String(client.egreso_alimentacion) : "",
      garantia_descripcion: client.garantia_descripcion || "",
      referencia_1_nombre: client.referencia_1_nombre || "",
      referencia_1_telefono: client.referencia_1_telefono || "",
      referencia_2_nombre: client.referencia_2_nombre || "",
      referencia_2_telefono: client.referencia_2_telefono || "",
      direccion: client.direccion || "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");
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
      const fullName = (client.full_name || `${client.nombres} ${client.apellidos}`).toLowerCase();
      return (
        fullName.includes(q) ||
        client.identificacion?.toLowerCase().includes(q) ||
        client.email?.toLowerCase().includes(q)
      );
    });
  }, [clients, search]);

  return (
    <AppLayout
      title="Perfil de Cliente"
      subtitle="Ingreso, edicion, consulta y ficha completa de clientes"
    >
      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="border-gray-200 shadow-xl xl:col-span-1">
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle className="text-base text-gray-900 sm:text-lg">
              {editingClientId ? "Editar perfil" : "Ingresar perfil"}
            </CardTitle>
            {editingClientId && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setEditingClientId(null);
                  setForm(initialForm);
                }}
              >
                Cancelar
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {formError && (
              <Alert variant="destructive" className="mb-4 border-red-200">
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            )}
            <form className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1" onSubmit={handleSubmit}>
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
                <Label>Identificacion</Label>
                <Input required value={form.identificacion} onChange={(e) => setForm((p) => ({ ...p, identificacion: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>Nombres</Label>
                <Input required value={form.nombres} onChange={(e) => setForm((p) => ({ ...p, nombres: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>Apellidos</Label>
                <Input value={form.apellidos} onChange={(e) => setForm((p) => ({ ...p, apellidos: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>Email</Label>
                <Input type="email" value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>Telefono 1</Label>
                <Input value={form.telefono_1} onChange={(e) => setForm((p) => ({ ...p, telefono_1: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>Telefono 2</Label>
                <Input value={form.telefono_2} onChange={(e) => setForm((p) => ({ ...p, telefono_2: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>Actividad Economica</Label>
                <Input value={form.actividad_economica} onChange={(e) => setForm((p) => ({ ...p, actividad_economica: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>Lugar de Trabajo</Label>
                <Input value={form.lugar_trabajo} onChange={(e) => setForm((p) => ({ ...p, lugar_trabajo: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>Antiguedad Laboral</Label>
                <Input value={form.antiguedad_laboral} onChange={(e) => setForm((p) => ({ ...p, antiguedad_laboral: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>Salario Bruto</Label>
                <Input type="number" min="0" step="0.01" value={form.salario_bruto} onChange={(e) => setForm((p) => ({ ...p, salario_bruto: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>INSS</Label>
                <Input type="number" min="0" step="0.01" value={form.inss} onChange={(e) => setForm((p) => ({ ...p, inss: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>IR</Label>
                <Input type="number" min="0" step="0.01" value={form.ir} onChange={(e) => setForm((p) => ({ ...p, ir: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>Egreso Alquiler</Label>
                <Input type="number" min="0" step="0.01" value={form.egreso_alquiler} onChange={(e) => setForm((p) => ({ ...p, egreso_alquiler: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>Egreso Servicios</Label>
                <Input type="number" min="0" step="0.01" value={form.egreso_servicios} onChange={(e) => setForm((p) => ({ ...p, egreso_servicios: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>Egreso Alimentacion</Label>
                <Input type="number" min="0" step="0.01" value={form.egreso_alimentacion} onChange={(e) => setForm((p) => ({ ...p, egreso_alimentacion: e.target.value }))} />
              </div>
              <div className="space-y-1.5 sm:col-span-2 xl:col-span-1">
                <Label>Garantia (Descripcion)</Label>
                <Input value={form.garantia_descripcion} onChange={(e) => setForm((p) => ({ ...p, garantia_descripcion: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>Referencia 1 Nombre</Label>
                <Input value={form.referencia_1_nombre} onChange={(e) => setForm((p) => ({ ...p, referencia_1_nombre: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>Referencia 1 Telefono</Label>
                <Input value={form.referencia_1_telefono} onChange={(e) => setForm((p) => ({ ...p, referencia_1_telefono: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>Referencia 2 Nombre</Label>
                <Input value={form.referencia_2_nombre} onChange={(e) => setForm((p) => ({ ...p, referencia_2_nombre: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>Referencia 2 Telefono</Label>
                <Input value={form.referencia_2_telefono} onChange={(e) => setForm((p) => ({ ...p, referencia_2_telefono: e.target.value }))} />
              </div>
              <div className="space-y-1.5 sm:col-span-2 xl:col-span-1">
                <Label>Direccion</Label>
                <Input value={form.direccion} onChange={(e) => setForm((p) => ({ ...p, direccion: e.target.value }))} />
              </div>
              <div className="sm:col-span-2 xl:col-span-1">
                <Button
                  type="submit"
                  className="w-full bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-700 hover:to-blue-700"
                  disabled={saving}
                >
                  {saving ? "Guardando..." : editingClientId ? "Actualizar perfil" : "Guardar perfil"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-6 xl:col-span-2">
          <Card className="border-gray-200 shadow-xl">
            <CardHeader>
              <CardTitle className="text-base text-gray-900 sm:text-lg">Consultar perfiles</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="mb-4">
                <Input placeholder="Buscar por nombre, identificacion o email" value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              <div className="overflow-x-auto rounded-md border border-gray-200">
                <table className="w-full min-w-[680px]">
                  <thead>
                    <tr className="border-b border-gray-100 text-left text-xs uppercase tracking-wider text-gray-500">
                      <th className="px-2 py-3">Cliente</th>
                      <th className="px-2 py-3">Identificacion</th>
                      <th className="px-2 py-3">Email</th>
                      <th className="px-2 py-3">Telefono</th>
                      <th className="px-2 py-3 text-right">Ingreso</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredClients.map((client) => (
                      <tr
                        key={client.id}
                        className="cursor-pointer border-b border-gray-50 text-sm hover:bg-cyan-50/40"
                        onClick={() => loadClientProfile(client.id)}
                      >
                        <td className="px-2 py-3 font-medium text-gray-900">
                          {client.full_name || `${client.nombres} ${client.apellidos === "." ? "" : client.apellidos}`.trim()}
                        </td>
                        <td className="whitespace-nowrap px-2 py-3 text-gray-700">{client.identificacion}</td>
                        <td className="px-2 py-3 text-gray-700">{client.email || "-"}</td>
                        <td className="whitespace-nowrap px-2 py-3 text-gray-700">{client.telefono || "-"}</td>
                        <td className="whitespace-nowrap px-2 py-3 text-right text-gray-700">
                          {fmt(Number(client.ingreso_mensual || 0))}
                        </td>
                      </tr>
                    ))}
                    {!loading && filteredClients.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-2 py-6 text-center text-sm text-gray-500">
                          Sin perfiles para mostrar.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          <Card className="border-gray-200 shadow-xl">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-base text-gray-900 sm:text-lg">Ficha de cliente</CardTitle>
              {selectedClient && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="border-cyan-300 text-cyan-700 hover:bg-cyan-50"
                  onClick={() => startEditingClient(selectedClient)}
                >
                  Editar datos
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {!selectedClient ? (
                <p className="text-sm text-gray-500">Selecciona un cliente para ver su ficha completa e historial.</p>
              ) : (
                <div className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-gray-200 bg-gradient-to-r from-cyan-50 to-blue-50 p-3">
                      <p className="text-xs text-gray-500">Nombre</p>
                      <p className="text-sm font-semibold text-gray-900">
                        {selectedClient.full_name || `${selectedClient.nombres} ${selectedClient.apellidos === "." ? "" : selectedClient.apellidos}`.trim()}
                      </p>
                    </div>
                    <div className="rounded-xl border border-gray-200 bg-gradient-to-r from-cyan-50 to-blue-50 p-3">
                      <p className="text-xs text-gray-500">Identificacion</p>
                      <p className="text-sm font-semibold text-gray-900">{selectedClient.identificacion}</p>
                    </div>
                    <div className="rounded-xl border border-gray-200 bg-gradient-to-r from-cyan-50 to-blue-50 p-3">
                      <p className="text-xs text-gray-500">Email</p>
                      <p className="truncate text-sm font-semibold text-gray-900">{selectedClient.email || "-"}</p>
                    </div>
                    <div className="rounded-xl border border-gray-200 bg-gradient-to-r from-cyan-50 to-blue-50 p-3">
                      <p className="text-xs text-gray-500">Telefono</p>
                      <p className="text-sm font-semibold text-gray-900">{selectedClient.telefono || "-"}</p>
                    </div>
                    <div className="rounded-xl border border-gray-200 bg-gradient-to-r from-cyan-50 to-blue-50 p-3 sm:col-span-2">
                      <p className="text-xs text-gray-500">Actividad Economica</p>
                      <p className="text-sm font-semibold text-gray-900">{selectedClient.ocupacion || "-"}</p>
                    </div>
                  </div>
                  <div className="overflow-x-auto rounded-md border border-gray-200">
                    <table className="w-full min-w-[600px]">
                      <thead>
                        <tr className="border-b border-gray-100 text-left text-xs uppercase tracking-wider text-gray-500">
                          <th className="px-2 py-2">Codigo</th>
                          <th className="px-2 py-2">Tipo</th>
                          <th className="px-2 py-2 text-right">Monto</th>
                          <th className="px-2 py-2">Estado</th>
                          <th className="px-2 py-2">Fecha</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedClientLoans.map((loan) => (
                          <tr key={loan.id} className="border-b border-gray-50 text-sm">
                            <td className="whitespace-nowrap px-2 py-2 text-gray-700">{loan.codigo || `#${loan.id}`}</td>
                            <td className="whitespace-nowrap px-2 py-2 text-gray-700">{loan.tipo_credito || "-"}</td>
                            <td className="whitespace-nowrap px-2 py-2 text-right text-gray-700">
                              {fmt(Number(loan.monto_solicitado || 0))}
                            </td>
                            <td className="whitespace-nowrap px-2 py-2">
                              <span
                                className={`rounded-full px-2 py-1 text-xs font-semibold ${
                                  loan.estado === "APROBADO" || loan.estado === "COMPLETADO"
                                    ? "bg-emerald-100 text-emerald-700"
                                    : loan.estado === "RECHAZADO"
                                      ? "bg-red-100 text-red-700"
                                      : "bg-amber-100 text-amber-700"
                                }`}
                              >
                                {loan.estado || "-"}
                              </span>
                            </td>
                            <td className="whitespace-nowrap px-2 py-2 text-gray-700">
                              {loan.fecha_solicitud ? new Date(loan.fecha_solicitud).toLocaleDateString(dateLocale) : "-"}
                            </td>
                          </tr>
                        ))}
                        {selectedClientLoans.length === 0 && (
                          <tr>
                            <td colSpan={5} className="px-2 py-4 text-center text-sm text-gray-500">
                              Sin historial crediticio.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </AppLayout>
  );
};

export default Clients;
