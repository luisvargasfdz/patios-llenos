import { BrowserRouter, Routes, Route, Navigate, Outlet } from "react-router-dom"
import { useAuth } from "@/contexts/AuthContext"
import MainLayout from "@/components/layout/MainLayout"
import Login from "@/pages/Login"
import Dashboard from "@/pages/Dashboard"
import ClientesList from "@/pages/clientes/ClientesList"
import ClienteDetail from "@/pages/clientes/ClienteDetail"
import OnboardingWizard from "@/pages/clientes/onboarding/OnboardingWizard"
import UsuariosList from "@/pages/usuarios/UsuariosList"
import PlanesList from "@/pages/planes/PlanesList"
import PublicOnboardingPage from "@/pages/onboarding/PublicOnboardingPage"

function ProtectedRoute({ roles }: { roles?: string[] }) {
  const { user, isLoading, isAuthenticated } = useAuth()
  if (isLoading) return <div className="flex h-screen items-center justify-center">Cargando...</div>
  if (!isAuthenticated) return <Navigate to="/login" replace />
  if (roles && user && !roles.includes(user.rol)) return <Navigate to="/" replace />
  return <Outlet />
}

export default function AppRoutes() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/onboarding" element={<PublicOnboardingPage />} />

        {/* Rutas protegidas con layout */}
        <Route element={<ProtectedRoute />}>
          <Route element={<MainLayout />}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/planes" element={<PlanesList />} />
            <Route path="/clientes" element={<ClientesList />} />
            <Route path="/clientes/nuevo" element={<OnboardingWizard />} />
            <Route path="/clientes/:id" element={<ClienteDetail />} />
            <Route
              path="/usuarios"
              element={
                <ProtectedRoute roles={["admin"]} />
              }
            >
              <Route index element={<UsuariosList />} />
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
