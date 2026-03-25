import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { Loader2, ChevronRight } from "lucide-react"
import { cn } from "@/lib/utils"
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
}

const inputCls = (hasError: boolean) =>
  cn(
    "w-full rounded-md border bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground",
    "focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent transition",
    hasError ? "border-destructive" : "border-input"
  )

export default function Step1DatosGenerales({ defaultValues, onNext, isLoading, error }: Props) {
  const {
    register,
    handleSubmit,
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

  const onSubmit = (data: FormData) => {
    onNext({
      nombre_comercial: data.nombre_comercial,
      rfc: data.rfc.toUpperCase(),
      razon_social: data.razon_social,
      regimen_fiscal: data.regimen_fiscal || undefined,
      codigo_postal_fiscal: data.codigo_postal_fiscal || undefined,
      notas: data.notas || undefined,
    })
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-foreground">Datos Generales</h2>
        <p className="text-sm text-muted-foreground mt-0.5">Información básica e identificación fiscal del cliente</p>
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

        {/* Notas */}
        <div className="sm:col-span-2 space-y-1.5">
          <label className="text-sm font-medium text-foreground">Notas internas</label>
          <textarea
            {...register("notas")}
            rows={3}
            placeholder="Observaciones, referencias, etc."
            className={cn(inputCls(false), "resize-none")}
          />
        </div>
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
