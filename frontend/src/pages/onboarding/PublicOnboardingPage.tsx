import { useEffect, useState } from "react"
import { useSearchParams } from "react-router-dom"
import { Loader2, AlertCircle } from "lucide-react"
import { onboardingPublicoApi } from "@/api/onboardingPublico"
import PublicOnboardingWizard from "./PublicOnboardingWizard"

export default function PublicOnboardingPage() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get("token")

  const [status, setStatus] = useState<"loading" | "valid" | "invalid" | "expired">("loading")

  useEffect(() => {
    if (!token) {
      setStatus("invalid")
      return
    }
    onboardingPublicoApi
      .validarToken(token)
      .then(() => setStatus("valid"))
      .catch((err) => {
        const code = err?.response?.status
        setStatus(code === 410 ? "expired" : "invalid")
      })
  }, [token])

  if (status === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="animate-spin text-muted-foreground" size={32} />
      </div>
    )
  }

  if (status === "invalid" || status === "expired") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="max-w-sm w-full rounded-xl border border-border bg-card p-8 text-center space-y-4">
          <div className="flex justify-center">
            <AlertCircle size={40} className="text-destructive" />
          </div>
          <h1 className="text-xl font-bold text-foreground">
            {status === "expired" ? "Link expirado" : "Link inválido"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {status === "expired"
              ? "Este link ya fue usado o ha expirado. Contacta a tu ejecutivo de ventas para obtener un nuevo link."
              : "El link de registro no es válido. Verifica que hayas copiado la URL completa."}
          </p>
        </div>
      </div>
    )
  }

  return <PublicOnboardingWizard token={token!} />
}
