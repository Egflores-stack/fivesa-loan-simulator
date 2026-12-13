const API_BASE_URL = (import.meta.env.VITE_API_URL || "/api").replace(/\/+$/, "");

export const ACTIVE_COMPANY_STORAGE_KEY = "credia_active_company_id";

export type CompanyInfo = {
  id: number;
  codigo: string;
  nombre: string;
  razon_social?: string | null;
  ruc?: string | null;
  moneda_codigo: string;
  moneda_locale: string;
  tipo_cambio: number;
  telefono?: string | null;
  email?: string | null;
  direccion?: string | null;
  soporte_email?: string | null;
  soporte_telefono?: string | null;
  activo?: boolean;
};

export type CompanyParameters = {
  seguroVidaPct: number;
  seguroDanosPct: number;
  comisionPct: number;
  diasMoraVencido: number;
  cuotasVencido: number;
  montoMin: number;
  montoMax: number;
  montoStep: number;
  montoDefault: number;
  plazoMin: number;
  plazoMax: number;
  plazoDefault: number;
  tasaDefault: number;
  tipoCambioOficial: number;
};

export type CatalogItem = {
  id: number;
  grupo: string;
  codigo: string;
  nombre: string;
  valor_extra?: Record<string, unknown>;
  orden: number;
  activo: boolean;
};

export type CompanyCatalogs = Record<string, CatalogItem[]>;

export type CompanyContextPayload = {
  company: CompanyInfo;
  parameters: CompanyParameters;
  catalogs: CompanyCatalogs;
};

export const DEFAULT_COMPANY_PARAMETERS: CompanyParameters = {
  seguroVidaPct: 0,
  seguroDanosPct: 0,
  comisionPct: 0,
  diasMoraVencido: 0,
  cuotasVencido: 0,
  montoMin: 5000,
  montoMax: 300000,
  montoStep: 1000,
  montoDefault: 50000,
  plazoMin: 3,
  plazoMax: 72,
  plazoDefault: 24,
  tasaDefault: 2,
  tipoCambioOficial: 36.6243,
};

export const getActiveCompanyIdFromStorage = (): number | null => {
  const raw = localStorage.getItem(ACTIVE_COMPANY_STORAGE_KEY);
  const parsed = raw ? parseInt(raw, 10) : NaN;
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
};

export const getActiveCompanyHeader = (): Record<string, string> => {
  const companyId = getActiveCompanyIdFromStorage();
  return companyId ? { "X-Company-Id": String(companyId) } : {};
};

export const formatCompanyCurrency = (
  value: number,
  company?: Pick<CompanyInfo, "moneda_codigo" | "moneda_locale"> | null,
  digits = 2,
) => {
  const currency = company?.moneda_codigo || "NIO";
  const locale = company?.moneda_locale || (currency === "USD" ? "en-US" : "es-NI");
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(Number(value || 0));
};

const buildHeaders = (token?: string, companyId?: number | null) => ({
  "Content-Type": "application/json",
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
  ...(companyId ? { "X-Company-Id": String(companyId) } : getActiveCompanyHeader()),
});

const parseError = async (response: Response) => {
  const body = await response.json().catch(() => ({}));
  return body.message || "No se pudo completar la solicitud.";
};

export const fetchPublicBranding = async (codigo?: string): Promise<CompanyInfo> => {
  const qs = codigo ? `?codigo=${encodeURIComponent(codigo)}` : "";
  const response = await fetch(`${API_BASE_URL}/public/branding${qs}`);
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  const data = (await response.json()) as { company: CompanyInfo };
  return data.company;
};

export const fetchCurrentCompanyContext = async (
  token: string,
  companyId?: number | null,
): Promise<CompanyContextPayload> => {
  const response = await fetch(`${API_BASE_URL}/companies/current`, {
    headers: buildHeaders(token, companyId),
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  return (await response.json()) as CompanyContextPayload;
};

export const fetchCompanies = async (
  token: string,
  includeInactive = false,
): Promise<CompanyInfo[]> => {
  const qs = includeInactive ? "?includeInactive=true" : "";
  const response = await fetch(`${API_BASE_URL}/companies${qs}`, {
    headers: buildHeaders(token),
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  const data = (await response.json()) as { companies: CompanyInfo[] };
  return data.companies;
};

export const createCompany = async (
  payload: Partial<CompanyInfo> & { codigo: string; nombre: string },
  token: string,
): Promise<CompanyInfo> => {
  const response = await fetch(`${API_BASE_URL}/companies`, {
    method: "POST",
    headers: buildHeaders(token),
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  const data = (await response.json()) as { company: CompanyInfo };
  return data.company;
};

export const updateCompany = async (
  id: number,
  payload: Partial<CompanyInfo>,
  token: string,
): Promise<CompanyInfo> => {
  const response = await fetch(`${API_BASE_URL}/companies/${id}`, {
    method: "PUT",
    headers: buildHeaders(token),
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  const data = (await response.json()) as { company: CompanyInfo };
  return data.company;
};

export const deleteCompany = async (id: number, token: string): Promise<void> => {
  const response = await fetch(`${API_BASE_URL}/companies/${id}`, {
    method: "DELETE",
    headers: buildHeaders(token),
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
};

export const upsertCatalogItem = async (
  payload: { grupo: string; codigo: string; nombre: string; orden?: number },
  token: string,
): Promise<CatalogItem> => {
  const response = await fetch(`${API_BASE_URL}/catalogs`, {
    method: "POST",
    headers: buildHeaders(token),
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
  const data = (await response.json()) as { item: CatalogItem };
  return data.item;
};

export const deleteCatalogItem = async (id: number, token: string): Promise<void> => {
  const response = await fetch(`${API_BASE_URL}/catalogs/${id}`, {
    method: "DELETE",
    headers: buildHeaders(token),
  });
  if (!response.ok) {
    throw new Error(await parseError(response));
  }
};
