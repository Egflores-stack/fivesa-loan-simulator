// pages/Login.tsx
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { fetchPublicBranding, type CompanyInfo } from "@/lib/companyApi";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertCircle, LogIn, Shield, Calculator, TrendingUp, Cloud, Key, Banknote, User } from "lucide-react";

const Login = () => {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [branding, setBranding] = useState<CompanyInfo | null>(null);
  const navigate = useNavigate();
  const { login } = useAuth();

  useEffect(() => {
    fetchPublicBranding()
      .then((company) => setBranding(company))
      .catch(() => setBranding(null));
  }, []);

  const brandName = branding?.nombre || "Credia";
  const brandSubtitle = branding?.razon_social || "Sistema de Simulacion Crediticia";
  const supportEmail = branding?.soporte_email || branding?.email || "";
  const supportPhone = branding?.soporte_telefono || branding?.telefono || "";

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      await login(username.trim(), password, remember);
      navigate("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo iniciar sesion");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-gradient-to-br from-gray-50 to-blue-50 px-4 py-6 md:flex-row md:gap-8 md:p-8">
      {/* Form first on mobile, right on desktop */}
      <div className="order-1 w-full max-w-md md:order-2 md:w-1/2">
        <Card className="border-gray-200 shadow-2xl">
          <CardHeader className="space-y-2 pb-5">
            <div className="mb-1 flex justify-center">
              <div className="rounded-full bg-gradient-to-r from-cyan-600 to-blue-600 p-3.5 shadow-lg">
                <Key className="h-6 w-6 text-white sm:h-7 sm:w-7" />
              </div>
            </div>
            <CardTitle className="text-center text-xl font-bold text-gray-900 sm:text-2xl">
              Acceso al Sistema
            </CardTitle>
            <CardDescription className="text-center text-gray-600">
              {brandName} • Plataforma Multiempresa
            </CardDescription>
          </CardHeader>

          <CardContent>
            {error && (
              <Alert variant="destructive" className="mb-5 border-red-200">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription className="font-medium">{error}</AlertDescription>
              </Alert>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="username" className="flex items-center gap-2 font-medium text-gray-700">
                  <span className="rounded bg-gray-100 p-1">
                    <User className="h-3.5 w-3.5 text-gray-600" />
                  </span>
                  Usuario o correo
                </Label>
                <div className="relative">
                  <Input
                    id="username"
                    type="text"
                    placeholder="Ingresa tu usuario"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                    className="h-11 bg-gray-50 pl-10 border-gray-300 focus:border-cyan-500 focus:ring-cyan-500"
                  />
                  <div className="absolute left-3 top-3 text-gray-400">
                    <span className="text-sm font-medium">@</span>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label htmlFor="password" className="flex items-center gap-2 font-medium text-gray-700">
                    <span className="rounded bg-gray-100 p-1">
                      <Shield className="h-3.5 w-3.5 text-gray-600" />
                    </span>
                    Contrasena de Acceso
                  </Label>
                  <Button
                    type="button"
                    variant="link"
                    className="h-auto px-0 text-xs font-medium text-cyan-600 hover:text-cyan-800 sm:text-sm"
                    onClick={() =>
                      alert(
                        "Si olvidaste tu contrasena, un administrador puede restablecerla en Configuracion > Usuarios.",
                      )
                    }
                  >
                    ¿Contrasena olvidada?
                  </Button>
                </div>
                <Input
                  id="password"
                  type="password"
                  placeholder="Ingresa tu contrasena"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="h-11 bg-gray-50 border-gray-300 focus:border-cyan-500 focus:ring-cyan-500"
                />
              </div>

              <div className="flex items-center space-x-2.5 pt-1">
                <input
                  type="checkbox"
                  id="remember"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  className="h-4 w-4 rounded border-gray-300 text-cyan-600 focus:ring-cyan-500"
                />
                <Label htmlFor="remember" className="text-sm font-normal text-gray-600">
                  Mantener sesion activa
                </Label>
              </div>

              <Button
                type="submit"
                className="h-11 w-full bg-gradient-to-r from-cyan-600 to-blue-600 text-base font-semibold shadow-md transition-all hover:from-cyan-700 hover:to-blue-700 hover:shadow-lg"
                disabled={loading}
              >
                {loading ? (
                  <>
                    <div className="mr-2 h-5 w-5 animate-spin rounded-full border-b-2 border-white" />
                    Verificando credenciales...
                  </>
                ) : (
                  <>
                    <LogIn className="mr-2.5 h-5 w-5" />
                    Ingresar a {brandName}
                  </>
                )}
              </Button>
            </form>
          </CardContent>

          <CardFooter className="flex flex-col border-t border-gray-100 pt-3">
            <div className="w-full text-center">
              <div className="mb-2 inline-flex items-center gap-2 text-xs text-gray-500">
                <Shield className="h-3 w-3 text-green-500" />
                <span>Conexion segura • Acceso autorizado</span>
              </div>
              <p className="text-xs text-gray-500">
                © {new Date().getFullYear()} {brandName}
              </p>
            </div>
          </CardFooter>
        </Card>

        {supportEmail && (
          <div className="mt-4 text-center">
            <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-lg border border-gray-200 bg-white/80 px-4 py-2 text-xs text-gray-600 sm:text-sm">
              <Cloud className="h-4 w-4 text-cyan-500" />
              <span>
                Soporte:{" "}
                <a
                  href={`mailto:${supportEmail}`}
                  className="font-medium text-cyan-600 hover:underline"
                >
                  {supportEmail}
                </a>
                {supportPhone ? ` • ${supportPhone}` : ""}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Brand/Info panel */}
      <div className="order-2 w-full max-w-lg px-2 py-2 md:order-1 md:w-1/2 md:p-8">
        <div className="mb-6 md:mb-8">
          <div className="mb-3 flex items-center gap-3">
            <div className="relative shrink-0">
              <div className="rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 p-3 shadow-lg">
                <Banknote className="h-7 w-7 text-white sm:h-8 sm:w-8" />
              </div>
              <div className="absolute -right-2 -top-2 rounded-full bg-gradient-to-r from-emerald-500 to-green-500 p-1.5 shadow-md">
                <Cloud className="h-3.5 w-3.5 text-white" />
              </div>
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-2xl font-bold text-gray-900 sm:text-3xl md:text-4xl">
                <span className="bg-gradient-to-r from-cyan-600 to-blue-600 bg-clip-text text-transparent">
                  {brandName}
                </span>
              </h1>
              <p className="mt-0.5 text-sm font-medium text-gray-700 sm:text-base">
                {brandSubtitle}
              </p>
            </div>
          </div>
          <p className="border-l-4 border-cyan-500 py-1 pl-4 text-sm text-gray-600 sm:text-base">
            Solucion integral multiempresa para analisis, simulacion y seguimiento crediticio
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3 md:grid-cols-1 md:space-y-4">
          <div className="flex items-start gap-3">
            <div className="shrink-0 rounded-xl bg-gradient-to-r from-cyan-100 to-blue-100 p-2.5 shadow-sm">
              <Calculator className="h-5 w-5 text-cyan-600 sm:h-6 sm:w-6" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-gray-900 sm:text-base">Simulacion Previa</h3>
              <p className="text-xs text-gray-600 sm:text-sm">Calculos precisos de tasas, plazos y cuotas desde BD</p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="shrink-0 rounded-xl bg-gradient-to-r from-emerald-100 to-green-100 p-2.5 shadow-sm">
              <TrendingUp className="h-5 w-5 text-emerald-600 sm:h-6 sm:w-6" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-gray-900 sm:text-base">Dashboard Analitico</h3>
              <p className="text-xs text-gray-600 sm:text-sm">Metricas de cartera por empresa y reportes</p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="shrink-0 rounded-xl bg-gradient-to-r from-violet-100 to-purple-100 p-2.5 shadow-sm">
              <Shield className="h-5 w-5 text-violet-600 sm:h-6 sm:w-6" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-gray-900 sm:text-base">Aislamiento Multiempresa</h3>
              <p className="text-xs text-gray-600 sm:text-sm">Clientes, creditos y parametros separados por empresa</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
