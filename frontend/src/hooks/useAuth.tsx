import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  clearStoredToken,
  getCurrentUser,
  getStoredToken,
  loginWithPostgres,
  logoutFromPostgres,
  saveStoredToken,
  type PostgresUser,
} from "@/lib/postgresAuth";
import {
  ACTIVE_COMPANY_STORAGE_KEY,
  DEFAULT_COMPANY_PARAMETERS,
  fetchCompanies,
  fetchCurrentCompanyContext,
  getActiveCompanyIdFromStorage,
  type CompanyCatalogs,
  type CompanyInfo,
  type CompanyParameters,
} from "@/lib/companyApi";

type AuthContextValue = {
  user: PostgresUser | null;
  token: string | null;
  isLoading: boolean;
  company: CompanyInfo | null;
  companies: CompanyInfo[];
  activeCompanyId: number | null;
  companyParameters: CompanyParameters;
  catalogs: CompanyCatalogs;
  login: (username: string, password: string, remember?: boolean) => Promise<void>;
  logout: () => Promise<void>;
  selectCompany: (companyId: number) => Promise<void>;
  refreshCompanyContext: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<PostgresUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [company, setCompany] = useState<CompanyInfo | null>(null);
  const [companies, setCompanies] = useState<CompanyInfo[]>([]);
  const [activeCompanyId, setActiveCompanyId] = useState<number | null>(null);
  const [companyParameters, setCompanyParameters] = useState<CompanyParameters>(
    DEFAULT_COMPANY_PARAMETERS,
  );
  const [catalogs, setCatalogs] = useState<CompanyCatalogs>({});

  const loadCompanyContext = useCallback(
    async (authToken: string, currentUser: PostgresUser, preferredCompanyId?: number | null) => {
      try {
        const storedCompanyId = currentUser.is_super_admin
          ? preferredCompanyId ?? getActiveCompanyIdFromStorage() ?? currentUser.empresa_id ?? null
          : currentUser.empresa_id ?? null;

        if (storedCompanyId) {
          localStorage.setItem(ACTIVE_COMPANY_STORAGE_KEY, String(storedCompanyId));
        }

        const [context, companyList] = await Promise.all([
          fetchCurrentCompanyContext(authToken, storedCompanyId),
          fetchCompanies(authToken).catch(() => []),
        ]);

        setCompany(context.company);
        setCompanyParameters(context.parameters || DEFAULT_COMPANY_PARAMETERS);
        setCatalogs(context.catalogs || {});
        setActiveCompanyId(context.company.id);
        setCompanies(companyList.length > 0 ? companyList : [context.company]);
        localStorage.setItem(ACTIVE_COMPANY_STORAGE_KEY, String(context.company.id));
      } catch (error) {
        console.error("Error cargando contexto de empresa:", error);
      }
    },
    [],
  );

  useEffect(() => {
    const storedToken = getStoredToken();
    if (!storedToken) {
      setIsLoading(false);
      return;
    }

    setToken(storedToken);

    getCurrentUser(storedToken)
      .then(async (currentUser) => {
        setUser(currentUser);
        await loadCompanyContext(storedToken, currentUser);
      })
      .catch(() => {
        clearStoredToken();
        localStorage.removeItem(ACTIVE_COMPANY_STORAGE_KEY);
        setToken(null);
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, [loadCompanyContext]);

  const login = async (username: string, password: string, remember = true) => {
    const { token: nextToken, user: loggedUser } = await loginWithPostgres({
      username,
      password,
    });
    setToken(nextToken);
    setUser(loggedUser);
    saveStoredToken(nextToken, remember);
    await loadCompanyContext(nextToken, loggedUser, loggedUser.empresa_id ?? null);
  };

  const logout = async () => {
    await logoutFromPostgres();
    setUser(null);
    setToken(null);
    setCompany(null);
    setCompanies([]);
    setActiveCompanyId(null);
    setCompanyParameters(DEFAULT_COMPANY_PARAMETERS);
    setCatalogs({});
    clearStoredToken();
    localStorage.removeItem(ACTIVE_COMPANY_STORAGE_KEY);
  };

  const selectCompany = useCallback(
    async (companyId: number) => {
      if (!token || !user) return;
      await loadCompanyContext(token, user, companyId);
    },
    [loadCompanyContext, token, user],
  );

  const refreshCompanyContext = useCallback(async () => {
    if (!token || !user) return;
    await loadCompanyContext(token, user, activeCompanyId);
  }, [activeCompanyId, loadCompanyContext, token, user]);

  const value = useMemo(
    () => ({
      user,
      token,
      isLoading,
      company,
      companies,
      activeCompanyId,
      companyParameters,
      catalogs,
      login,
      logout,
      selectCompany,
      refreshCompanyContext,
    }),
    [
      user,
      token,
      isLoading,
      company,
      companies,
      activeCompanyId,
      companyParameters,
      catalogs,
      selectCompany,
      refreshCompanyContext,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
