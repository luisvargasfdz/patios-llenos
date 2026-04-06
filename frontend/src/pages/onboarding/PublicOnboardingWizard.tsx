import { useState } from "react"
import { useMutation } from "@tanstack/react-query"
import { Check, CheckCircle, AlertCircle } from "lucide-react"
import { cn, getApiErrorMsg } from "@/lib/utils"
import { onboardingPublicoApi } from "@/api/onboardingPublico"
import Step1DatosGenerales from "@/pages/clientes/onboarding/Step1DatosGenerales"
import type { OnboardingData } from "@/pages/clientes/onboarding/OnboardingWizard"
import PublicStep2Sucursales from "./PublicStep2Sucursales"
import PublicStep3Agentes from "./PublicStep3Agentes"
import PublicStep5Catalogos from "./PublicStep5Catalogos"

const STEPS = [
  { label: "Datos Generales" },
  { label: "Sucursales" },
  { label: "Agentes" },
  { label: "Catálogos" },
]

interface Props {
  token: string
}

export default function PublicOnboardingWizard({ token }: Props) {
  const [step, setStep] = useState(0)
  const [clienteId, setClienteId] = useState<string | null>(null)
  const [data, setData] = useState<Partial<OnboardingData>>({})
  const [finished, setFinished] = useState(false)
  const [errorPopup, setErrorPopup] = useState<string | null>(null)

  const crearCliente = useMutation({
    mutationFn: (payload: Parameters<typeof onboardingPublicoApi.crearCliente>[1]) =>
      onboardingPublicoApi.crearCliente(token, payload),
    onSuccess: (cliente) => {
      setClienteId(cliente.id)
      setStep(1)
    },
    onError: (e: unknown) => setErrorPopup(getApiErrorMsg(e)),
  })

  const actualizarCliente = useMutation({
    mutationFn: (payload: Parameters<typeof onboardingPublicoApi.crearCliente>[1]) =>
      onboardingPublicoApi.actualizarDatosGenerales(token, clienteId!, payload),
    onSuccess: () => setStep(1),
    onError: (e: unknown) => setErrorPopup(getApiErrorMsg(e)),
  })

  const handleStep1 = (values: Partial<OnboardingData>) => {
    setData((d) => ({ ...d, ...values }))
    const payload = {
      nombre_comercial: values.nombre_comercial!,
      notas: values.notas || undefined,
      datos_fiscales: {
        rfc: values.rfc!,
        razon_social: values.razon_social!,
        regimen_fiscal: values.regimen_fiscal || undefined,
        codigo_postal_fiscal: values.codigo_postal_fiscal || undefined,
      },
    }
    if (clienteId) {
      actualizarCliente.mutate(payload)
    } else {
      crearCliente.mutate(payload)
    }
  }

  const next = () => setStep((s) => Math.min(s + 1, STEPS.length - 1))
  const prev = () => setStep((s) => Math.max(s - 1, 0))

  if (finished) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="max-w-sm w-full rounded-xl border border-border bg-card p-8 text-center space-y-4">
          <div className="flex justify-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-green-100 dark:bg-green-900/30">
              <CheckCircle size={36} className="text-green-600 dark:text-green-400" />
            </div>
          </div>
          <h1 className="text-xl font-bold text-foreground">¡Registro completado!</h1>
          <p className="text-sm text-muted-foreground">
            Tu información fue recibida correctamente. Nos pondremos en contacto contigo pronto para confirmar tu cuenta.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background py-8 px-4">
      {errorPopup && (
        <div
          className="fixed top-20 right-6 z-[9999] flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 px-5 py-3.5 shadow-lg backdrop-blur-sm max-w-sm cursor-pointer"
          onClick={() => setErrorPopup(null)}
        >
          <AlertCircle size={18} className="text-red-500 shrink-0 mt-0.5" />
          <span className="text-sm font-medium text-red-700 dark:text-red-400">{errorPopup}</span>
        </div>
      )}
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Registro de Cliente</h1>
          <p className="text-muted-foreground mt-1">Completa los 4 pasos para finalizar tu registro</p>
        </div>

        {/* Stepper */}
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center">
            {STEPS.map((s, i) => (
              <div key={i} className="flex items-center flex-1 last:flex-none">
                <div
                  className={cn(
                    "flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-xs font-bold",
                    i < step
                      ? "bg-primary-400 text-black"
                      : i === step
                      ? "bg-secondary-600 text-white"
                      : "bg-muted text-muted-foreground"
                  )}
                >
                  {i < step ? <Check size={14} /> : i + 1}
                </div>
                <span
                  className={cn(
                    "ml-2 hidden text-xs font-medium sm:block",
                    i === step ? "text-foreground" : "text-muted-foreground"
                  )}
                >
                  {s.label}
                </span>
                {i < STEPS.length - 1 && (
                  <div className={cn("mx-2 flex-1 h-0.5", i < step ? "bg-primary-400" : "bg-border")} />
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Contenido del paso */}
        <div className="rounded-xl border border-border bg-card p-6">
          {step === 0 && (
            <Step1DatosGenerales
              defaultValues={data}
              onNext={handleStep1}
              isLoading={crearCliente.isPending}
              error={
              (crearCliente.error as any)?.response?.data?.detail ||
              crearCliente.error?.message ||
              (actualizarCliente.error as any)?.response?.data?.detail ||
              actualizarCliente.error?.message
            }
              hideNotas
            />
          )}
          {step === 1 && clienteId && (
            <PublicStep2Sucursales token={token} clienteId={clienteId} onNext={next} onPrev={prev} />
          )}
          {step === 2 && clienteId && (
            <PublicStep3Agentes token={token} clienteId={clienteId} onNext={next} onPrev={prev} />
          )}
          {step === 3 && clienteId && (
            <PublicStep5Catalogos token={token} clienteId={clienteId} onFinish={() => setFinished(true)} onPrev={prev} />
          )}
        </div>
      </div>
    </div>
  )
}
