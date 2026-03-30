import { useRef, useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { Loader2, ChevronRight, Upload, CheckCircle2, AlertCircle, FileText } from "lucide-react"
import { cn } from "@/lib/utils"
import { clientesApi } from "@/api/clientes"
import type { OnboardingData } from "./OnboardingWizard"

const REGIMENES = [
  { value: "601", label: "601 - General de Ley Personas Morales" },
  { value: "612", label: "612 - Personas Físicas con Actividades Empresariales" },
  { value: "616", label: "616 - Sin obligaciones fiscales" },
  { value: "621", label: "621 - Incorporación Fiscal" },
  { value: "626", label: "626 - Régimen Simplificado de Confianza" },
]

const schema = z.object({
  nombre_comercial: z.string().min(1, "Requerido"),
  rfc: z.string().regex(/^[A-ZÑ&]{3,4}[0-9]{6}[A-Z0-9]{3}$/, "RFC inválido (ej: XAXX010101000)"),
  razon_social: z.string().min(1, "Requerido"),
  regimen_fiscal: z.string().optional(),
  codigo_postal_fiscal: z
    .string()
    .refine((v) => !v || /^\d{5}$/.test(v), "Debe tener 5 dígitos")
    .optional(),
  notas: z.string().optional(),
})
type FormData = z.infer<typeof schema>

interface Props {
  defaultValues: Partial<OnboardingData>
  onNext: (values: Partial<OnboardingData>) => void
  isLoading: boolean
  error?: string
  hideNotas?: boolean
}

const inputCls = (hasError: boolean) =>
  cn(
    "w-full rounded-md border bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground",
    "focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent transition",
    hasError ? "border-destructive" : "border-input"
  )

export default function Step1DatosGenerales({ defaultValues, onNext, isLoading, error, hideNotas }: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [analizando, setAnalizando] = useState(false)
  const [archivoNombre, setArchivoNombre] = useState<string | null>(null)
  const [extraccionMsg, setExtraccionMsg] = useState<{
    tipo: "ok" | "parcial"
    texto: string
  } | null>(null)
  const [camposExtras, setCamposExtras] = useState<{
    curp?: string
    fecha_inicio_operaciones?: string
    estado_padron?: string
    domicilio_calle?: string
    domicilio_colonia?: string
    domicilio_municipio?: string
    domicilio_estado?: string
  }>({})

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      nombre_comercial: defaultValues.nombre_comercial ?? "",
      rfc: defaultValues.rfc ?? "",
      razon_social: defaultValues.razon_social ?? "",
      regimen_fiscal: defaultValues.regimen_fiscal ?? "",
      codigo_postal_fiscal: defaultValues.codigo_postal_fiscal ?? "",
      notas: defaultValues.notas ?? "",
    },
  })

  async function handleConstanciaChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    setArchivoNombre(file.name)
    setAnalizando(true)
    setExtraccionMsg(null)

    try {
      const datos = await clientesApi.analizarConstancia(file)
      console.log("=== CONSTANCIA FISCAL - DATOS EXTRAÍDOS ===")
      console.log(JSON.stringify(datos, null, 2))
      console.log("===========================================")
      let extraidos = 0

      if (datos.rfc) { setValue("rfc", datos.rfc, { shouldValidate: true }); extraidos++ }
      if (datos.razon_social) { setValue("razon_social", datos.razon_social, { shouldValidate: true }); extraidos++ }
      if (datos.regimen_fiscal) { setValue("regimen_fiscal", datos.regimen_fiscal); extraidos++ }
      if (datos.codigo_postal_fiscal) { setValue("codigo_postal_fiscal", datos.codigo_postal_fiscal, { shouldValidate: true }); extraidos++ }
      setCamposExtras({
        curp: datos.curp ?? undefined,
        fecha_inicio_operaciones: datos.fecha_inicio_operaciones ?? undefined,
        estado_padron: datos.estado_padron ?? undefined,
        domicilio_calle: datos.domicilio_calle ?? undefined,
        domicilio_colonia: datos.domicilio_colonia ?? undefined,
        domicilio_municipio: datos.domicilio_municipio ?? undefined,
        domicilio_estado: datos.domicilio_estado ?? undefined,
      })

      setExtraccionMsg({
        tipo: extraidos >= 3 ? "ok" : "parcial",
        texto:
          extraidos >= 3
            ? `${extraidos} campos extraídos automáticamente — revisa y corrige si es necesario`
            : `Solo se extrajeron ${extraidos} de 4 campos — completa los restantes manualmente`,
      })
    } catch {
      setExtraccionMsg({
        tipo: "parcial",
        texto: "No se pudieron extraer datos del PDF — llena los campos manualmente",
      })
    } finally {
      setAnalizando(false)
    }
  }

  const onSubmit = (data: FormData) => {
    onNext({
      nombre_comercial: data.nombre_comercial,
      rfc: data.rfc.toUpperCase(),
      razon_social: data.razon_social,
      regimen_fiscal: data.regimen_fiscal || undefined,
      codigo_postal_fiscal: data.codigo_postal_fiscal || undefined,
      notas: data.notas || undefined,
      ...camposExtras,
    })
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-foreground">Datos Generales</h2>
        <p className="text-sm text-muted-foreground mt-0.5">Información básica e identificación fiscal del cliente</p>
      </div>

      {/* Carga de Constancia de Situación Fiscal */}
      <div
        className={cn(
          "rounded-lg border-2 border-dashed p-4 transition-colors",
          analizando
            ? "border-primary-400 bg-primary-400/5"
            : extraccionMsg?.tipo === "ok"
            ? "border-green-400 bg-green-50/50 dark:bg-green-950/20"
            : "border-border hover:border-primary-400/50"
        )}
      >
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-muted">
            <FileText size={16} className="text-muted-foreground" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-foreground">Constancia de Situación Fiscal</p>
            <p className="text-xs text-muted-foreground mt-0.5 truncate">
              {archivoNombre ?? "Sube el PDF del SAT para auto-rellenar los campos"}
            </p>
          </div>
          <label
            className={cn(
              "flex shrink-0 items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium transition-colors",
              analizando
                ? "cursor-not-allowed bg-muted text-muted-foreground"
                : "cursor-pointer bg-secondary-600 text-white hover:bg-secondary-700"
            )}
          >
            {analizando ? (
              <Loader2 size={13} className="animate-spin" />
            ) : (
              <Upload size={13} />
            )}
            {analizando ? "Analizando..." : archivoNombre ? "Cambiar" : "Subir PDF"}
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,application/pdf"
              className="hidden"
              disabled={analizando}
              onChange={handleConstanciaChange}
            />
          </label>
        </div>

        {extraccionMsg && (
          <div
            className={cn(
              "mt-3 flex items-start gap-1.5 text-xs",
              extraccionMsg.tipo === "ok"
                ? "text-green-700 dark:text-green-400"
                : "text-amber-700 dark:text-amber-400"
            )}
          >
            {extraccionMsg.tipo === "ok" ? (
              <CheckCircle2 size={13} className="mt-0.5 shrink-0" />
            ) : (
              <AlertCircle size={13} className="mt-0.5 shrink-0" />
            )}
            {extraccionMsg.texto}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {/* Nombre comercial */}
        <div className="sm:col-span-2 space-y-1.5">
          <label className="text-sm font-medium text-foreground">
            Nombre Comercial <span className="text-destructive">*</span>
          </label>
          <input
            {...register("nombre_comercial")}
            placeholder="Ej: Llantas del Norte"
            className={inputCls(!!errors.nombre_comercial)}
          />
          {errors.nombre_comercial && (
            <p className="text-xs text-destructive">{errors.nombre_comercial.message}</p>
          )}
        </div>

        {/* RFC */}
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground">
            RFC <span className="text-destructive">*</span>
          </label>
          <input
            {...register("rfc")}
            placeholder="XAXX010101000"
            className={inputCls(!!errors.rfc)}
            style={{ textTransform: "uppercase" }}
            onInput={(e) => {
              const el = e.currentTarget
              el.value = el.value.toUpperCase()
            }}
          />
          {errors.rfc && <p className="text-xs text-destructive">{errors.rfc.message}</p>}
        </div>

        {/* Razón social */}
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground">
            Razón Social <span className="text-destructive">*</span>
          </label>
          <input
            {...register("razon_social")}
            placeholder="Ej: Llantas del Norte S.A. de C.V."
            className={inputCls(!!errors.razon_social)}
          />
          {errors.razon_social && (
            <p className="text-xs text-destructive">{errors.razon_social.message}</p>
          )}
        </div>

        {/* Régimen fiscal */}
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground">Régimen Fiscal</label>
          <select
            {...register("regimen_fiscal")}
            className={cn(inputCls(false), "cursor-pointer")}
          >
            <option value="">Seleccionar...</option>
            {REGIMENES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </div>

        {/* CP Fiscal */}
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground">C.P. Fiscal</label>
          <input
            {...register("codigo_postal_fiscal")}
            placeholder="00000"
            maxLength={5}
            className={inputCls(!!errors.codigo_postal_fiscal)}
          />
          {errors.codigo_postal_fiscal && (
            <p className="text-xs text-destructive">{errors.codigo_postal_fiscal.message}</p>
          )}
        </div>

        {/* Notas — solo visible en el wizard interno */}
        {!hideNotas && (
          <div className="sm:col-span-2 space-y-1.5">
            <label className="text-sm font-medium text-foreground">Notas internas</label>
            <textarea
              {...register("notas")}
              rows={3}
              placeholder="Observaciones, referencias, etc."
              className={cn(inputCls(false), "resize-none")}
            />
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-md bg-destructive/10 border border-destructive/20 px-3 py-2">
          <p className="text-sm text-destructive">{error}</p>
        </div>
      )}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={isLoading}
          className={cn(
            "flex items-center gap-2 rounded-md px-5 py-2.5 text-sm font-semibold transition-colors",
            "bg-primary-400 text-black hover:bg-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-400",
            isLoading && "opacity-70 cursor-not-allowed"
          )}
        >
          {isLoading && <Loader2 size={16} className="animate-spin" />}
          {isLoading ? "Guardando..." : "Siguiente"}
          {!isLoading && <ChevronRight size={16} />}
        </button>
      </div>
    </form>
  )
}
