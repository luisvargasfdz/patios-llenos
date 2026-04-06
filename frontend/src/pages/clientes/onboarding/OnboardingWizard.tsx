import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { useMutation } from "@tanstack/react-query"
import { Check, AlertCircle } from "lucide-react"
import { cn, getApiErrorMsg } from "@/lib/utils"
import { clientesApi } from "@/api/clientes"
import Step1DatosGenerales from "./Step1DatosGenerales"
import Step2Sucursales from "./Step2Sucursales"
import Step3Agentes from "./Step3Agentes"
import Step4ConfigComercial from "./Step4ConfigComercial"
import Step5Catalogos from "./Step5Catalogos"

const STEPS = [
  { label: "Datos Generales" },
  { label: "Sucursales" },
  { label: "Agentes" },
  { label: "Config. Comercial" },
  { label: "Catálogos" },
]

export interface OnboardingData {
  // Step 1
  nombre_comercial: string
  notas: string
  rfc: string
  razon_social: string
  regimen_fiscal: string
  codigo_postal_fiscal: string
  curp: string
  fecha_inicio_operaciones: string
  estado_padron: string
  domicilio_calle: string
  domicilio_colonia: string
  domicilio_municipio: string
  domicilio_estado: string
  // Step 4
  concepto_facturacion: string
  email_facturacion: string
  metodo_pago_sat: string
  forma_pago_sat: string
  uso_cfdi: string
  facturacion_programada: boolean
  frecuencia_facturacion: string
  dia_facturacion: string
  dias_credito: string
}

export default function OnboardingWizard() {
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [clienteId, setClienteId] = useState<string | null>(null)
  const [data, setData] = useState<Partial<OnboardingData>>({})
  const [errorPopup, setErrorPopup] = useState<string | null>(null)

  const crearCliente = useMutation({
    mutationFn: clientesApi.crear,
    onSuccess: (cliente) => {
      setClienteId(cliente.id)
      setStep(1)
    },
    onError: (e: unknown) => setErrorPopup(getApiErrorMsg(e)),
  })

  const actualizarCliente = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Parameters<typeof clientesApi.crear>[0] }) =>
      clientesApi.actualizarDatosGenerales(id, payload),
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
        curp: values.curp || undefined,
        fecha_inicio_operaciones: values.fecha_inicio_operaciones || undefined,
        estado_padron: values.estado_padron || undefined,
        domicilio_calle: values.domicilio_calle || undefined,
        domicilio_colonia: values.domicilio_colonia || undefined,
        domicilio_municipio: values.domicilio_municipio || undefined,
        domicilio_estado: values.domicilio_estado || undefined,
      },
    }
    if (clienteId) {
      actualizarCliente.mutate({ id: clienteId, payload })
    } else {
      crearCliente.mutate(payload)
    }
  }

  const next = () => setStep((s) => Math.min(s + 1, STEPS.length - 1))
  const prev = () => setStep((s) => Math.max(s - 1, 0))
  const finish = () => navigate(clienteId ? `/clientes/${clienteId}` : "/clientes")

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {errorPopup && (
        <div
          className="fixed top-20 right-6 z-[9999] flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 px-5 py-3.5 shadow-lg backdrop-blur-sm max-w-sm cursor-pointer"
          onClick={() => setErrorPopup(null)}
        >
          <AlertCircle size={18} className="text-red-500 shrink-0 mt-0.5" />
          <span className="text-sm font-medium text-red-700 dark:text-red-400">{errorPopup}</span>
        </div>
      )}
      <div>
        <h1 className="text-2xl font-bold text-foreground">Nuevo Cliente</h1>
        <p className="text-muted-foreground mt-1">Completa los 5 pasos para registrar el cliente</p>
      </div>

      {/* Stepper */}
      <div className="rounded-xl border border-border bg-card p-4">
        <div className="flex items-center">
          {STEPS.map((s, i) => (
            <div key={i} className="flex items-center flex-1 last:flex-none">
              <button
                onClick={() => clienteId && i > 0 ? setStep(i) : undefined}
                className={cn(
                  "flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-xs font-bold transition-colors",
                  i < step
                    ? "bg-primary-400 text-black"
                    : i === step
                    ? "bg-secondary-600 text-white"
                    : "bg-muted text-muted-foreground"
                )}
              >
                {i < step ? <Check size={14} /> : i + 1}
              </button>
              <span className={cn(
                "ml-2 hidden text-xs font-medium sm:block",
                i === step ? "text-foreground" : "text-muted-foreground"
              )}>
                {s.label}
              </span>
              {i < STEPS.length - 1 && (
                <div className={cn(
                  "mx-2 flex-1 h-0.5",
                  i < step ? "bg-primary-400" : "bg-border"
                )} />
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
            isLoading={crearCliente.isPending || actualizarCliente.isPending}
            error={
              (crearCliente.error as any)?.response?.data?.detail ||
              crearCliente.error?.message ||
              (actualizarCliente.error as any)?.response?.data?.detail ||
              actualizarCliente.error?.message
            }
          />
        )}
        {step === 1 && clienteId && (
          <Step2Sucursales clienteId={clienteId} onNext={next} onPrev={prev} />
        )}
        {step === 2 && clienteId && (
          <Step3Agentes clienteId={clienteId} onNext={next} onPrev={prev} />
        )}
        {step === 3 && clienteId && (
          <Step4ConfigComercial clienteId={clienteId} onNext={next} onPrev={prev} />
        )}
        {step === 4 && clienteId && (
          <Step5Catalogos clienteId={clienteId} onFinish={finish} onPrev={prev} />
        )}
      </div>
    </div>
  )
}
