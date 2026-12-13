// pages/Index.tsx
import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { Banknote, Cloud, Shield, TrendingUp, Calculator } from "lucide-react";

const Index = () => {
  const { user, isLoading } = useAuth();
  const [showLoader, setShowLoader] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setShowLoader(false);
    }, 800);

    return () => clearTimeout(timer);
  }, []);

  if (isLoading || showLoader) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-between bg-gradient-to-br from-gray-50 to-blue-50 p-6">
        <div />

        <div className="flex flex-col items-center">
          <div className="mb-8 text-center animate-fade-in">
            <div className="mb-5 flex justify-center">
              <div className="rounded-2xl bg-gradient-to-r from-cyan-600 to-blue-600 p-4 shadow-xl animate-pulse">
                <Banknote className="h-10 w-10 text-white sm:h-12 sm:w-12" />
              </div>
            </div>
            <h1 className="mb-2 text-3xl font-bold text-gray-900 sm:text-4xl md:text-5xl">
              <span className="bg-gradient-to-r from-cyan-600 to-blue-700 bg-clip-text text-transparent">
                Credia
              </span>
            </h1>
            <p className="text-base text-gray-600 sm:text-lg">Sistema de Simulacion Crediticia</p>
          </div>

          <div className="mb-8">
            <div className="mx-auto h-10 w-10 animate-spin rounded-full border-b-2 border-cyan-600" />
          </div>

          <div className="max-w-md text-center">
            <p className="mb-2 text-sm text-gray-500">Inicializando sistema seguro...</p>
            <div className="flex items-center justify-center gap-2 text-xs text-gray-400 sm:text-sm">
              <Shield className="h-4 w-4" />
              <span>Verificando credenciales</span>
              <Cloud className="h-4 w-4" />
            </div>
          </div>

          <div className="mt-10 grid w-full max-w-2xl grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
            {[
              { icon: Calculator, text: "Simulacion", color: "from-cyan-100 to-blue-100" },
              { icon: TrendingUp, text: "Analitica", color: "from-blue-100 to-cyan-100" },
              { icon: Shield, text: "Seguro", color: "from-green-100 to-emerald-100" },
              { icon: Cloud, text: "Multiempresa", color: "from-violet-100 to-purple-100" },
            ].map((item, index) => (
              <div
                key={item.text}
                className={`rounded-lg bg-gradient-to-r ${item.color} p-3 text-center animate-pulse`}
                style={{ animationDelay: `${index * 0.1}s` }}
              >
                <item.icon className="mx-auto mb-1 h-5 w-5 text-gray-600" />
                <p className="text-xs font-medium text-gray-600">{item.text}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-8 text-center">
          <p className="text-xs text-gray-400">
            © {new Date().getFullYear()} Credia • Plataforma Multiempresa
          </p>
        </div>
      </div>
    );
  }

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Navigate to="/login" replace />;
};

export default Index;
