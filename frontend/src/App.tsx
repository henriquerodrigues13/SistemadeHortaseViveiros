import { useEffect } from "react";
import { MotionConfig } from "motion/react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AlertasPage } from "@/pages/AlertasPage";
import { AuditoriaPage } from "@/pages/AuditoriaPage";
import { CadastroAdminPage } from "@/pages/CadastroAdminPage";
import { ColheitasPage } from "@/pages/ColheitasPage";
import { CronogramaPage } from "@/pages/CronogramaPage";
import { DashboardPage } from "@/pages/DashboardPage";
import { EducacaoPage } from "@/pages/EducacaoPage";
import { EspeciesPage } from "@/pages/EspeciesPage";
import { HortasPage } from "@/pages/HortasPage";
import { LoginPage } from "@/pages/LoginPage";
import { PlantiosPage } from "@/pages/PlantiosPage";
import { UsuariosPage } from "@/pages/UsuariosPage";
import { ViveiroPage } from "@/pages/ViveiroPage";
import { SemeiaProvider } from "@/services/store";
import { SessionProvider } from "@/services/session";
import { consumirAvisoSessao } from "@/services/api/sessao";

/** Mostra o aviso de sessão expirada uma única vez após o redirecionamento ao login. */
function AvisoSessao() {
  useEffect(() => {
    if (consumirAvisoSessao()) {
      toast.warning("Sua sessão expirou. Entre novamente.");
    }
  }, []);
  return null;
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <SessionProvider>
        <SemeiaProvider>
          <TooltipProvider>
            <BrowserRouter>
              <Routes>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/cadastro" element={<CadastroAdminPage />} />
                <Route
                  element={
                    <ProtectedRoute>
                      <AppShell />
                    </ProtectedRoute>
                  }
                >
                  <Route index element={<DashboardPage />} />
                  <Route path="/cronograma" element={<CronogramaPage />} />
                  <Route path="/plantios" element={<PlantiosPage />} />
                  <Route path="/colheitas" element={<ColheitasPage />} />
                  <Route path="/alertas" element={<AlertasPage />} />
                  <Route path="/viveiro" element={<ViveiroPage />} />
                  <Route path="/especies" element={<EspeciesPage />} />
                  <Route path="/educacao" element={<EducacaoPage />} />
                  <Route path="/hortas" element={<HortasPage />} />
                  <Route
                    path="/usuarios"
                    element={
                      <ProtectedRoute feature="usuarios_gerenciar">
                        <UsuariosPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/auditoria"
                    element={
                      <ProtectedRoute feature="auditoria">
                        <AuditoriaPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Route>
              </Routes>
            </BrowserRouter>
            <Toaster richColors position="bottom-right" />
            <AvisoSessao />
          </TooltipProvider>
        </SemeiaProvider>
      </SessionProvider>
    </MotionConfig>
  );
}

export default App;
