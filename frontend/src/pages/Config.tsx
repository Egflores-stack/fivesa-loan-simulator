import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import AppLayout from "@/components/AppLayout";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import {
  createCompany,
  DEFAULT_COMPANY_PARAMETERS,
  deleteCatalogItem,
  deleteCompany,
  fetchCompanies,
  updateCompany,
  upsertCatalogItem,
  type CompanyInfo,
} from "@/lib/companyApi";
import {
  changeOwnPassword,
  createUser,
  deleteUser,
  fetchParameters,
  fetchUsers,
  type ConfigUser,
  type Parameters,
  updateParameters,
  updateUser,
} from "@/lib/configApi";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

const slugify = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toLowerCase();

const buildSuggestedUsername = (firstName: string, lastName: string) => {
  const firstInitial = slugify(firstName).charAt(0);
  const lastPart = slugify(lastName);
  return `${firstInitial}${lastPart}`.trim();
};

const CATALOG_GROUPS = [
  { value: "TIPO_CREDITO", label: "Tipos de Credito" },
  { value: "FRECUENCIA_PAGO", label: "Frecuencias de Pago" },
  { value: "TIPO_IDENTIFICACION", label: "Tipos de Identificacion" },
  { value: "TIPO_ACCESO", label: "Tipos de Acceso" },
  { value: "ROL_USUARIO", label: "Roles de Usuario" },
];

const Config = () => {
  const { user, token, company, activeCompanyId, catalogs, refreshCompanyContext } = useAuth();
  const isSuperAdmin = Boolean(user?.is_super_admin);

  const [users, setUsers] = useState<ConfigUser[]>([]);
  const [companyList, setCompanyList] = useState<CompanyInfo[]>([]);
  const [parameters, setParameters] = useState<Parameters>(DEFAULT_COMPANY_PARAMETERS);
  const [loading, setLoading] = useState(true);
  const [savingParameters, setSavingParameters] = useState(false);
  const [creatingUser, setCreatingUser] = useState(false);
  const [savingCompany, setSavingCompany] = useState(false);
  const [savingCatalog, setSavingCatalog] = useState(false);
  const [savingOwnPassword, setSavingOwnPassword] = useState(false);

  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });

  const [companyForm, setCompanyForm] = useState({
    codigo: "",
    nombre: "",
    razon_social: "",
    ruc: "",
    moneda_codigo: "NIO",
    moneda_locale: "es-NI",
    tipo_cambio: "36.6243",
    telefono: "",
    email: "",
    direccion: "",
    soporte_email: "",
    soporte_telefono: "",
  });

  const [editingCompany, setEditingCompany] = useState<CompanyInfo | null>(null);

  const [catalogForm, setCatalogForm] = useState({
    grupo: "TIPO_CREDITO",
    codigo: "",
    nombre: "",
    orden: "1",
  });

  const [userForm, setUserForm] = useState({
    first_name: "",
    last_name: "",
    username: "",
    email: "",
    empresa_id: activeCompanyId ? String(activeCompanyId) : "",
    access_type: "Demo",
    description: "",
    role: "Asesor",
    password: "",
  });

  const [editingUser, setEditingUser] = useState<ConfigUser | null>(null);
  const [editForm, setEditForm] = useState({
    first_name: "",
    last_name: "",
    username: "",
    email: "",
    empresa_id: "",
    access_type: "Demo",
    description: "",
    role: "Asesor",
    password: "",
  });

  const roleOptions = useMemo(() => {
    const items = catalogs.ROL_USUARIO || [];
    return items.length > 0
      ? items.map((item) => item.codigo)
      : ["Administrador", "Supervisor", "Asesor"];
  }, [catalogs.ROL_USUARIO]);

  const accessTypeOptions = useMemo(() => {
    const items = catalogs.TIPO_ACCESO || [];
    return items.length > 0 ? items.map((item) => item.codigo) : ["Demo", "Alquiler"];
  }, [catalogs.TIPO_ACCESO]);

  const loadData = useCallback(async () => {
    if (!token || !isSuperAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [usersResponse, parametersResponse, companiesResponse] = await Promise.all([
        fetchUsers(token, true),
        fetchParameters(token),
        fetchCompanies(token, true),
      ]);
      setUsers(usersResponse);
      setParameters(parametersResponse);
      setCompanyList(companiesResponse);
    } catch (error) {
      toast({
        title: "No se pudo cargar la configuracion",
        description: error instanceof Error ? error.message : "Intenta nuevamente.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin, token]);

  useEffect(() => {
    loadData();
  }, [loadData, activeCompanyId]);

  useEffect(() => {
    if (activeCompanyId) {
      setUserForm((prev) => ({ ...prev, empresa_id: prev.empresa_id || String(activeCompanyId) }));
    }
  }, [activeCompanyId]);

  const handleParametersChange = (field: keyof Parameters, value: string) => {
    const numericValue = Number(value);
    setParameters((prev) => ({
      ...prev,
      [field]: Number.isNaN(numericValue) ? 0 : numericValue,
    }));
  };

  const handleSaveParameters = async () => {
    if (!token) return;
    setSavingParameters(true);
    try {
      const updated = await updateParameters(parameters, token);
      setParameters(updated);
      await refreshCompanyContext();
      toast({ title: "Parametros actualizados para la empresa activa" });
    } catch (error) {
      toast({
        title: "No se pudieron guardar los parametros",
        description: error instanceof Error ? error.message : "Intenta nuevamente.",
        variant: "destructive",
      });
    } finally {
      setSavingParameters(false);
    }
  };

  const handleChangeOwnPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;

    if (!passwordForm.currentPassword || !passwordForm.newPassword) {
      toast({ title: "Completa los campos requeridos", variant: "destructive" });
      return;
    }
    if (passwordForm.newPassword.length < 6) {
      toast({ title: "La nueva clave debe tener al menos 6 caracteres", variant: "destructive" });
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      toast({ title: "Las claves no coinciden", variant: "destructive" });
      return;
    }

    setSavingOwnPassword(true);
    try {
      await changeOwnPassword(
        {
          currentPassword: passwordForm.currentPassword,
          newPassword: passwordForm.newPassword,
        },
        token,
      );
      setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      toast({ title: "Clave actualizada" });
    } catch (error) {
      toast({
        title: "No se pudo actualizar la clave",
        description: error instanceof Error ? error.message : "Intenta nuevamente.",
        variant: "destructive",
      });
    } finally {
      setSavingOwnPassword(false);
    }
  };

  const handleCreateOrUpdateCompany = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    setSavingCompany(true);
    try {
      if (editingCompany) {
        await updateCompany(
          editingCompany.id,
          {
            nombre: companyForm.nombre,
            razon_social: companyForm.razon_social,
            ruc: companyForm.ruc,
            moneda_codigo: companyForm.moneda_codigo,
            moneda_locale: companyForm.moneda_locale,
            tipo_cambio: Number(companyForm.tipo_cambio || 36.6243),
            telefono: companyForm.telefono,
            email: companyForm.email,
            direccion: companyForm.direccion,
            soporte_email: companyForm.soporte_email,
            soporte_telefono: companyForm.soporte_telefono,
          },
          token,
        );
        toast({ title: "Empresa actualizada" });
        setEditingCompany(null);
      } else {
        await createCompany(
          {
            codigo: companyForm.codigo,
            nombre: companyForm.nombre,
            razon_social: companyForm.razon_social,
            ruc: companyForm.ruc,
            moneda_codigo: companyForm.moneda_codigo,
            moneda_locale: companyForm.moneda_locale,
            tipo_cambio: Number(companyForm.tipo_cambio || 36.6243),
            telefono: companyForm.telefono,
            email: companyForm.email,
            direccion: companyForm.direccion,
            soporte_email: companyForm.soporte_email,
            soporte_telefono: companyForm.soporte_telefono,
          },
          token,
        );
        toast({ title: "Empresa creada con parametros y catalogos iniciales" });
      }
      setCompanyForm({
        codigo: "",
        nombre: "",
        razon_social: "",
        ruc: "",
        moneda_codigo: "NIO",
        moneda_locale: "es-NI",
        tipo_cambio: "36.6243",
        telefono: "",
        email: "",
        direccion: "",
        soporte_email: "",
        soporte_telefono: "",
      });
      await loadData();
      await refreshCompanyContext();
    } catch (error) {
      toast({
        title: "No se pudo guardar la empresa",
        description: error instanceof Error ? error.message : "Intenta nuevamente.",
        variant: "destructive",
      });
    } finally {
      setSavingCompany(false);
    }
  };

  const handleDeactivateCompany = async (item: CompanyInfo) => {
    if (!token) return;
    if (!window.confirm(`¿Deseas desactivar la empresa ${item.nombre}?`)) return;
    try {
      await deleteCompany(item.id, token);
      toast({ title: "Empresa desactivada" });
      await loadData();
      await refreshCompanyContext();
    } catch (error) {
      toast({
        title: "No se pudo desactivar la empresa",
        description: error instanceof Error ? error.message : "Intenta nuevamente.",
        variant: "destructive",
      });
    }
  };

  const handleSaveCatalogItem = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    setSavingCatalog(true);
    try {
      await upsertCatalogItem(
        {
          grupo: catalogForm.grupo,
          codigo: catalogForm.codigo,
          nombre: catalogForm.nombre,
          orden: Number(catalogForm.orden || 0),
        },
        token,
      );
      setCatalogForm((prev) => ({ ...prev, codigo: "", nombre: "" }));
      await refreshCompanyContext();
      toast({ title: "Elemento de catalogo guardado" });
    } catch (error) {
      toast({
        title: "No se pudo guardar el catalogo",
        description: error instanceof Error ? error.message : "Intenta nuevamente.",
        variant: "destructive",
      });
    } finally {
      setSavingCatalog(false);
    }
  };

  const handleDeleteCatalogItem = async (id: number) => {
    if (!token) return;
    try {
      await deleteCatalogItem(id, token);
      await refreshCompanyContext();
      toast({ title: "Elemento desactivado" });
    } catch (error) {
      toast({
        title: "No se pudo desactivar",
        description: error instanceof Error ? error.message : "Intenta nuevamente.",
        variant: "destructive",
      });
    }
  };

  const handleUserFormChange = (field: keyof typeof userForm, value: string) => {
    setUserForm((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "first_name" || field === "last_name") {
        next.username = buildSuggestedUsername(
          field === "first_name" ? value : prev.first_name,
          field === "last_name" ? value : prev.last_name,
        );
      }
      return next;
    });
  };

  const handleCreateUser = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    setCreatingUser(true);
    try {
      const createdUser = await createUser(
        {
          ...userForm,
          empresa_id: userForm.empresa_id ? Number(userForm.empresa_id) : activeCompanyId,
        },
        token,
      );
      setUsers((prev) => [createdUser, ...prev]);
      setUserForm({
        first_name: "",
        last_name: "",
        username: "",
        email: "",
        empresa_id: activeCompanyId ? String(activeCompanyId) : "",
        access_type: accessTypeOptions[0] || "Demo",
        description: "",
        role: "Asesor",
        password: "",
      });
      toast({ title: "Usuario creado" });
    } catch (error) {
      toast({
        title: "No se pudo crear el usuario",
        description: error instanceof Error ? error.message : "Intenta nuevamente.",
        variant: "destructive",
      });
    } finally {
      setCreatingUser(false);
    }
  };

  const openEditDialog = (configUser: ConfigUser) => {
    setEditingUser(configUser);
    setEditForm({
      first_name: configUser.first_name || "",
      last_name: configUser.last_name || "",
      username: configUser.username || "",
      email: configUser.email || "",
      empresa_id: configUser.empresa_id ? String(configUser.empresa_id) : activeCompanyId ? String(activeCompanyId) : "",
      access_type: configUser.access_type || "Demo",
      description: configUser.description || "",
      role: configUser.role || "Asesor",
      password: "",
    });
  };

  const handleUpdateUser = async () => {
    if (!token || !editingUser) return;
    try {
      const updatedUser = await updateUser(
        editingUser.id,
        {
          first_name: editForm.first_name,
          last_name: editForm.last_name,
          username: editForm.username,
          email: editForm.email,
          empresa_id: editForm.empresa_id ? Number(editForm.empresa_id) : undefined,
          access_type: editForm.access_type,
          description: editForm.description,
          role: editForm.role,
          ...(editForm.password ? { password: editForm.password } : {}),
        },
        token,
      );
      setUsers((prev) => prev.map((item) => (item.id === updatedUser.id ? updatedUser : item)));
      setEditingUser(null);
      toast({ title: "Usuario actualizado" });
    } catch (error) {
      toast({
        title: "No se pudo actualizar el usuario",
        description: error instanceof Error ? error.message : "Intenta nuevamente.",
        variant: "destructive",
      });
    }
  };

  const handleDeleteUser = async (configUser: ConfigUser) => {
    if (!token) return;
    if (!window.confirm(`¿Seguro que deseas desactivar el usuario ${configUser.username}?`)) return;
    try {
      await deleteUser(configUser.id, token);
      setUsers((prev) => prev.filter((item) => item.id !== configUser.id));
      toast({ title: "Usuario desactivado" });
    } catch (error) {
      toast({
        title: "No se pudo desactivar el usuario",
        description: error instanceof Error ? error.message : "Intenta nuevamente.",
        variant: "destructive",
      });
    }
  };

  const activeCatalogList = useMemo(
    () => catalogs[catalogForm.grupo] || [],
    [catalogs, catalogForm.grupo],
  );

  return (
    <AppLayout
      title="Configuracion"
      subtitle={`Parametrizacion multiempresa, catalogos, usuarios y seguridad${company ? ` — ${company.nombre}` : ""}`}
    >
      <div className="space-y-6">
        <Card className="border-gray-200 shadow-xl">
          <CardHeader>
            <CardTitle className="text-base sm:text-lg">Seguridad de acceso</CardTitle>
            <CardDescription>
              Cambia tu clave personal para mantener seguro tu acceso al sistema.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[repeat(3,minmax(0,1fr))_auto] lg:items-end"
              onSubmit={handleChangeOwnPassword}
            >
              <div>
                <label className="text-sm font-medium text-foreground">Clave actual</label>
                <Input
                  type="password"
                  value={passwordForm.currentPassword}
                  onChange={(e) => setPasswordForm((p) => ({ ...p, currentPassword: e.target.value }))}
                  required
                />
              </div>
              <div>
                <label className="text-sm font-medium text-foreground">Nueva clave</label>
                <Input
                  type="password"
                  value={passwordForm.newPassword}
                  onChange={(e) => setPasswordForm((p) => ({ ...p, newPassword: e.target.value }))}
                  required
                />
              </div>
              <div>
                <label className="text-sm font-medium text-foreground">Confirmar nueva clave</label>
                <Input
                  type="password"
                  value={passwordForm.confirmPassword}
                  onChange={(e) => setPasswordForm((p) => ({ ...p, confirmPassword: e.target.value }))}
                  required
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-1 lg:justify-self-end">
                <Button type="submit" className="w-full lg:w-auto" disabled={savingOwnPassword}>
                  {savingOwnPassword ? "Guardando..." : "Cambiar clave"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {!isSuperAdmin ? (
          <Card className="border-gray-200 shadow-xl">
            <CardHeader>
              <CardTitle className="text-base sm:text-lg">Parametrizacion avanzada</CardTitle>
              <CardDescription>
                Solo el super admin puede gestionar empresas, parametros globales, catalogos y usuarios.
              </CardDescription>
            </CardHeader>
          </Card>
        ) : (
          <Tabs defaultValue="parameters" className="space-y-4">
            <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1">
              <TabsTrigger value="parameters">Parametros ({company?.codigo || "Empresa"})</TabsTrigger>
              <TabsTrigger value="companies">Empresas</TabsTrigger>
              <TabsTrigger value="catalogs">Catalogos</TabsTrigger>
              <TabsTrigger value="users">Usuarios</TabsTrigger>
            </TabsList>

            <TabsContent value="parameters">
              <Card className="border-gray-200 shadow-xl">
                <CardHeader>
                  <CardTitle className="text-base sm:text-lg">
                    Parametros financieros, mora y simulador — {company?.nombre}
                  </CardTitle>
                  <CardDescription>
                    Todos estos valores se consultan en tiempo real desde la tabla pa.parametros por empresa.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <div>
                      <label className="text-sm font-medium">Seguro de vida (%)</label>
                      <Input type="number" step="0.01" min={0} value={parameters.seguroVidaPct} onChange={(e) => handleParametersChange("seguroVidaPct", e.target.value)} />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Seguro de danos (%)</label>
                      <Input type="number" step="0.01" min={0} value={parameters.seguroDanosPct} onChange={(e) => handleParametersChange("seguroDanosPct", e.target.value)} />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Comision desembolso (%)</label>
                      <Input type="number" step="0.01" min={0} value={parameters.comisionPct} onChange={(e) => handleParametersChange("comisionPct", e.target.value)} />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Dias de mora vencido</label>
                      <Input type="number" min={0} value={parameters.diasMoraVencido} onChange={(e) => handleParametersChange("diasMoraVencido", e.target.value)} />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Cuotas vencidas</label>
                      <Input type="number" min={0} value={parameters.cuotasVencido} onChange={(e) => handleParametersChange("cuotasVencido", e.target.value)} />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Tipo de cambio oficial</label>
                      <Input type="number" step="0.0001" min={0} value={parameters.tipoCambioOficial} onChange={(e) => handleParametersChange("tipoCambioOficial", e.target.value)} />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Simulador - Monto minimo</label>
                      <Input type="number" min={0} value={parameters.montoMin} onChange={(e) => handleParametersChange("montoMin", e.target.value)} />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Simulador - Monto maximo</label>
                      <Input type="number" min={0} value={parameters.montoMax} onChange={(e) => handleParametersChange("montoMax", e.target.value)} />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Simulador - Paso monto</label>
                      <Input type="number" min={1} value={parameters.montoStep} onChange={(e) => handleParametersChange("montoStep", e.target.value)} />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Simulador - Monto inicial</label>
                      <Input type="number" min={0} value={parameters.montoDefault} onChange={(e) => handleParametersChange("montoDefault", e.target.value)} />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Simulador - Plazo minimo (meses)</label>
                      <Input type="number" min={1} value={parameters.plazoMin} onChange={(e) => handleParametersChange("plazoMin", e.target.value)} />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Simulador - Plazo maximo (meses)</label>
                      <Input type="number" min={1} value={parameters.plazoMax} onChange={(e) => handleParametersChange("plazoMax", e.target.value)} />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Simulador - Plazo inicial (meses)</label>
                      <Input type="number" min={1} value={parameters.plazoDefault} onChange={(e) => handleParametersChange("plazoDefault", e.target.value)} />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Simulador - Tasa inicial (%)</label>
                      <Input type="number" step="0.01" min={0} value={parameters.tasaDefault} onChange={(e) => handleParametersChange("tasaDefault", e.target.value)} />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <Button onClick={handleSaveParameters} disabled={savingParameters}>
                      {savingParameters ? "Guardando..." : "Guardar parametros"}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="companies">
              <Card className="border-gray-200 shadow-xl">
                <CardHeader>
                  <CardTitle className="text-base sm:text-lg">
                    {editingCompany ? `Editar empresa: ${editingCompany.nombre}` : "Gestion de Empresas"}
                  </CardTitle>
                  <CardDescription>
                    Cada empresa tiene sus propios clientes, creditos, amortizaciones, parametros y catalogos aislados.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <form className="space-y-4 rounded-lg border border-dashed p-4" onSubmit={handleCreateOrUpdateCompany}>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      <div>
                        <label className="text-sm font-medium">Codigo</label>
                        <Input
                          value={companyForm.codigo}
                          disabled={Boolean(editingCompany)}
                          placeholder="EMP01"
                          onChange={(e) => setCompanyForm((p) => ({ ...p, codigo: e.target.value.toUpperCase() }))}
                          required={!editingCompany}
                        />
                      </div>
                      <div>
                        <label className="text-sm font-medium">Nombre comercial</label>
                        <Input value={companyForm.nombre} onChange={(e) => setCompanyForm((p) => ({ ...p, nombre: e.target.value }))} required />
                      </div>
                      <div>
                        <label className="text-sm font-medium">Razon social</label>
                        <Input value={companyForm.razon_social} onChange={(e) => setCompanyForm((p) => ({ ...p, razon_social: e.target.value }))} />
                      </div>
                      <div>
                        <label className="text-sm font-medium">RUC / NIT</label>
                        <Input value={companyForm.ruc} onChange={(e) => setCompanyForm((p) => ({ ...p, ruc: e.target.value }))} />
                      </div>
                      <div>
                        <label className="text-sm font-medium">Moneda (NIO / USD / GTQ...)</label>
                        <Input value={companyForm.moneda_codigo} onChange={(e) => setCompanyForm((p) => ({ ...p, moneda_codigo: e.target.value.toUpperCase() }))} required />
                      </div>
                      <div>
                        <label className="text-sm font-medium">Locale (es-NI / en-US...)</label>
                        <Input value={companyForm.moneda_locale} onChange={(e) => setCompanyForm((p) => ({ ...p, moneda_locale: e.target.value }))} required />
                      </div>
                      <div>
                        <label className="text-sm font-medium">Tipo de cambio</label>
                        <Input type="number" step="0.0001" min={0} value={companyForm.tipo_cambio} onChange={(e) => setCompanyForm((p) => ({ ...p, tipo_cambio: e.target.value }))} required />
                      </div>
                      <div>
                        <label className="text-sm font-medium">Email de soporte</label>
                        <Input type="email" value={companyForm.soporte_email} onChange={(e) => setCompanyForm((p) => ({ ...p, soporte_email: e.target.value }))} />
                      </div>
                      <div>
                        <label className="text-sm font-medium">Telefono de soporte</label>
                        <Input value={companyForm.soporte_telefono} onChange={(e) => setCompanyForm((p) => ({ ...p, soporte_telefono: e.target.value }))} />
                      </div>
                    </div>
                    <div className="flex flex-wrap justify-end gap-2">
                      {editingCompany && (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            setEditingCompany(null);
                            setCompanyForm({
                              codigo: "",
                              nombre: "",
                              razon_social: "",
                              ruc: "",
                              moneda_codigo: "NIO",
                              moneda_locale: "es-NI",
                              tipo_cambio: "36.6243",
                              telefono: "",
                              email: "",
                              direccion: "",
                              soporte_email: "",
                              soporte_telefono: "",
                            });
                          }}
                        >
                          Cancelar
                        </Button>
                      )}
                      <Button type="submit" disabled={savingCompany}>
                        {savingCompany ? "Guardando..." : editingCompany ? "Actualizar empresa" : "Crear empresa"}
                      </Button>
                    </div>
                  </form>

                  <div className="rounded-lg border">
                    <Table className="min-w-[680px]">
                      <TableHeader>
                        <TableRow>
                          <TableHead>Codigo</TableHead>
                          <TableHead>Nombre</TableHead>
                          <TableHead>Moneda</TableHead>
                          <TableHead className="text-right">Tipo Cambio</TableHead>
                          <TableHead>Estado</TableHead>
                          <TableHead className="text-right">Acciones</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {companyList.map((item) => (
                          <TableRow key={item.id}>
                            <TableCell className="whitespace-nowrap font-medium">{item.codigo}</TableCell>
                            <TableCell>{item.nombre}</TableCell>
                            <TableCell className="whitespace-nowrap">{item.moneda_codigo} ({item.moneda_locale})</TableCell>
                            <TableCell className="whitespace-nowrap text-right">{Number(item.tipo_cambio || 0).toFixed(4)}</TableCell>
                            <TableCell className="whitespace-nowrap">
                              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${item.activo ? "bg-emerald-100 text-emerald-700" : "bg-gray-100 text-gray-600"}`}>
                                {item.activo ? "Activa" : "Inactiva"}
                              </span>
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-right">
                              <div className="flex justify-end gap-2">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    setEditingCompany(item);
                                    setCompanyForm({
                                      codigo: item.codigo,
                                      nombre: item.nombre,
                                      razon_social: item.razon_social || "",
                                      ruc: item.ruc || "",
                                      moneda_codigo: item.moneda_codigo || "NIO",
                                      moneda_locale: item.moneda_locale || "es-NI",
                                      tipo_cambio: String(item.tipo_cambio ?? 36.6243),
                                      telefono: item.telefono || "",
                                      email: item.email || "",
                                      direccion: item.direccion || "",
                                      soporte_email: item.soporte_email || "",
                                      soporte_telefono: item.soporte_telefono || "",
                                    });
                                  }}
                                >
                                  Editar
                                </Button>
                                {item.activo && (
                                  <Button size="sm" variant="destructive" onClick={() => handleDeactivateCompany(item)}>
                                    Desactivar
                                  </Button>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="catalogs">
              <Card className="border-gray-200 shadow-xl">
                <CardHeader>
                  <CardTitle className="text-base sm:text-lg">Catalogos de {company?.nombre}</CardTitle>
                  <CardDescription>
                    Administra tipos de credito, frecuencias, tipos de identificacion y acceso desde pa.catalogos.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <form className="grid gap-4 rounded-lg border border-dashed p-4 sm:grid-cols-2 lg:grid-cols-4" onSubmit={handleSaveCatalogItem}>
                    <div>
                      <label className="text-sm font-medium">Grupo</label>
                      <Select value={catalogForm.grupo} onValueChange={(v) => setCatalogForm((p) => ({ ...p, grupo: v }))}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {CATALOG_GROUPS.map((g) => (
                            <SelectItem key={g.value} value={g.value}>{g.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <label className="text-sm font-medium">Codigo</label>
                      <Input value={catalogForm.codigo} onChange={(e) => setCatalogForm((p) => ({ ...p, codigo: e.target.value }))} required />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Nombre visible</label>
                      <Input value={catalogForm.nombre} onChange={(e) => setCatalogForm((p) => ({ ...p, nombre: e.target.value }))} required />
                    </div>
                    <div className="flex items-end gap-2">
                      <div className="w-20">
                        <label className="text-sm font-medium">Orden</label>
                        <Input type="number" value={catalogForm.orden} onChange={(e) => setCatalogForm((p) => ({ ...p, orden: e.target.value }))} />
                      </div>
                      <Button type="submit" className="flex-1" disabled={savingCatalog}>
                        {savingCatalog ? "..." : "Agregar"}
                      </Button>
                    </div>
                  </form>

                  <div className="rounded-lg border">
                    <Table className="min-w-[480px]">
                      <TableHeader>
                        <TableRow>
                          <TableHead>Codigo</TableHead>
                          <TableHead>Nombre</TableHead>
                          <TableHead className="text-right">Orden</TableHead>
                          <TableHead className="text-right">Acciones</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {activeCatalogList.map((item) => (
                          <TableRow key={item.id}>
                            <TableCell className="font-medium">{item.codigo}</TableCell>
                            <TableCell>{item.nombre}</TableCell>
                            <TableCell className="text-right">{item.orden}</TableCell>
                            <TableCell className="text-right">
                              <Button size="sm" variant="destructive" onClick={() => handleDeleteCatalogItem(item.id)}>
                                Quitar
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                        {activeCatalogList.length === 0 && (
                          <TableRow>
                            <TableCell colSpan={4} className="text-center text-muted-foreground">
                              No hay elementos activos en este catalogo.
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="users">
              <Card className="border-gray-200 shadow-xl">
                <CardHeader>
                  <CardTitle className="text-base sm:text-lg">Parametrizacion de usuarios</CardTitle>
                  <CardDescription>
                    Asigna cada usuario a su empresa, rol y tipo de acceso.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <form className="space-y-4 rounded-lg border border-dashed p-4" onSubmit={handleCreateUser}>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="text-sm font-medium text-foreground">Nombre</label>
                        <Input value={userForm.first_name} onChange={(e) => handleUserFormChange("first_name", e.target.value)} required />
                      </div>
                      <div>
                        <label className="text-sm font-medium text-foreground">Apellido</label>
                        <Input value={userForm.last_name} onChange={(e) => handleUserFormChange("last_name", e.target.value)} required />
                      </div>
                      <div>
                        <label className="text-sm font-medium text-foreground">Usuario</label>
                        <Input value={userForm.username} onChange={(e) => handleUserFormChange("username", e.target.value)} required />
                      </div>
                      <div>
                        <label className="text-sm font-medium text-foreground">Email</label>
                        <Input type="email" value={userForm.email} onChange={(e) => handleUserFormChange("email", e.target.value)} required />
                      </div>
                      <div>
                        <label className="text-sm font-medium text-foreground">Empresa</label>
                        <Select value={userForm.empresa_id} onValueChange={(v) => handleUserFormChange("empresa_id", v)}>
                          <SelectTrigger><SelectValue placeholder="Selecciona empresa" /></SelectTrigger>
                          <SelectContent>
                            {companyList.filter((c) => c.activo !== false).map((item) => (
                              <SelectItem key={item.id} value={String(item.id)}>
                                {item.codigo} - {item.nombre}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <label className="text-sm font-medium text-foreground">Tipo de acceso</label>
                        <Select value={userForm.access_type} onValueChange={(v) => handleUserFormChange("access_type", v)}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {accessTypeOptions.map((accessType) => (
                              <SelectItem key={accessType} value={accessType}>{accessType}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <label className="text-sm font-medium text-foreground">Rol</label>
                        <Select value={userForm.role} onValueChange={(v) => handleUserFormChange("role", v)}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {roleOptions.map((role) => (
                              <SelectItem key={role} value={role}>{role}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <label className="text-sm font-medium text-foreground">Contrasena temporal</label>
                        <Input type="password" value={userForm.password} onChange={(e) => handleUserFormChange("password", e.target.value)} required />
                      </div>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-foreground">Descripcion</label>
                      <Textarea rows={2} value={userForm.description} onChange={(e) => handleUserFormChange("description", e.target.value)} />
                    </div>
                    <div className="flex justify-end">
                      <Button type="submit" disabled={creatingUser}>
                        {creatingUser ? "Creando..." : "Crear usuario"}
                      </Button>
                    </div>
                  </form>

                  <div className="rounded-lg border">
                    <Table className="min-w-[740px]">
                      <TableHeader>
                        <TableRow>
                          <TableHead>Usuario</TableHead>
                          <TableHead>Nombre</TableHead>
                          <TableHead>Empresa</TableHead>
                          <TableHead>Acceso</TableHead>
                          <TableHead>Rol</TableHead>
                          <TableHead>Alta</TableHead>
                          <TableHead className="text-right">Acciones</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {loading ? (
                          <TableRow>
                            <TableCell colSpan={7} className="text-center text-muted-foreground">
                              Cargando usuarios...
                            </TableCell>
                          </TableRow>
                        ) : users.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={7} className="text-center text-muted-foreground">
                              No hay usuarios registrados.
                            </TableCell>
                          </TableRow>
                        ) : (
                          users.map((configUser) => (
                            <TableRow key={configUser.id}>
                              <TableCell className="whitespace-nowrap font-medium">{configUser.username}</TableCell>
                              <TableCell>{configUser.full_name || "-"}</TableCell>
                              <TableCell className="whitespace-nowrap">{configUser.empresa_nombre || configUser.company || "-"}</TableCell>
                              <TableCell className="whitespace-nowrap">{configUser.access_type || "-"}</TableCell>
                              <TableCell className="whitespace-nowrap">{configUser.role}</TableCell>
                              <TableCell className="whitespace-nowrap">
                                {new Date(configUser.created_at).toLocaleDateString(company?.moneda_locale || "es-NI")}
                              </TableCell>
                              <TableCell className="whitespace-nowrap text-right">
                                <div className="flex justify-end gap-2">
                                  <Button variant="outline" size="sm" onClick={() => openEditDialog(configUser)}>
                                    Editar
                                  </Button>
                                  {!configUser.is_super_admin && (
                                    <Button variant="destructive" size="sm" onClick={() => handleDeleteUser(configUser)}>
                                      Desactivar
                                    </Button>
                                  )}
                                </div>
                              </TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        )}
      </div>

      <Dialog open={Boolean(editingUser)} onOpenChange={(open) => !open && setEditingUser(null)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Editar usuario</DialogTitle>
            <DialogDescription>
              Ajusta los datos de negocio, empresa y acceso del usuario.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2 sm:grid-cols-2">
            <div>
              <label className="text-sm font-medium">Nombre</label>
              <Input value={editForm.first_name} onChange={(e) => setEditForm((p) => ({ ...p, first_name: e.target.value }))} />
            </div>
            <div>
              <label className="text-sm font-medium">Apellido</label>
              <Input value={editForm.last_name} onChange={(e) => setEditForm((p) => ({ ...p, last_name: e.target.value }))} />
            </div>
            <div>
              <label className="text-sm font-medium">Usuario</label>
              <Input value={editForm.username} onChange={(e) => setEditForm((p) => ({ ...p, username: e.target.value }))} />
            </div>
            <div>
              <label className="text-sm font-medium">Email</label>
              <Input type="email" value={editForm.email} onChange={(e) => setEditForm((p) => ({ ...p, email: e.target.value }))} />
            </div>
            <div>
              <label className="text-sm font-medium">Empresa</label>
              <Select value={editForm.empresa_id} onValueChange={(v) => setEditForm((p) => ({ ...p, empresa_id: v }))}>
                <SelectTrigger><SelectValue placeholder="Selecciona empresa" /></SelectTrigger>
                <SelectContent>
                  {companyList.filter((c) => c.activo !== false).map((item) => (
                    <SelectItem key={item.id} value={String(item.id)}>
                      {item.codigo} - {item.nombre}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium">Tipo de acceso</label>
              <Select value={editForm.access_type} onValueChange={(v) => setEditForm((p) => ({ ...p, access_type: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {accessTypeOptions.map((accessType) => (
                    <SelectItem key={accessType} value={accessType}>{accessType}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium">Rol</label>
              <Select value={editForm.role} onValueChange={(v) => setEditForm((p) => ({ ...p, role: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {roleOptions.map((role) => (
                    <SelectItem key={role} value={role}>{role}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium">Nueva contrasena (opcional)</label>
              <Input type="password" value={editForm.password} onChange={(e) => setEditForm((p) => ({ ...p, password: e.target.value }))} />
            </div>
            <div className="sm:col-span-2">
              <label className="text-sm font-medium">Descripcion</label>
              <Textarea rows={3} value={editForm.description} onChange={(e) => setEditForm((p) => ({ ...p, description: e.target.value }))} />
            </div>
          </div>
          <DialogFooter className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setEditingUser(null)}>Cancelar</Button>
            <Button onClick={handleUpdateUser}>Guardar cambios</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
};

export default Config;
