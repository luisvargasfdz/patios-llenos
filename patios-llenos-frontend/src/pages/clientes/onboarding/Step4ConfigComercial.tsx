import { useQuery } from "@tanstack/react-query"
import { useMutation } from "@tanstack/react-query"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { clientesApi } from "@/api/clientes"
import { catalogosApi } from "@/api/catalogos"

const METODOS_PAGO = [
  { value: "PUE", label: "PUE - Pago en una sola exhibición" },
  { value: "PPD", label: "PPD - Pago en parcialidades o diferido" },
]
const FORMAS_PAGO = [
  { value: "01", label: "01 - Efectivo" },
  { value: "02", label: "02 - Cheque nominativo" },
  { value: "03", label: "03 - Transferencia electrónica" },
  { value: "04", label: "04 - Tarjeta de crédito" },
  { value: "28", label: "28 - Tarjeta de débito" },
  { value: "99", label: "99 - Por definir" },
]
const USOS_CFDI = [
  { value: "G01", label: "G01 - Adquisición de mercancias" },
  { value: "G03", label: "G03 - Gastos en general" },
  { value: "I01", label: "I01 - Construcciones" },
  { value: "I08", label: "I08 - Otra maquinaria y equipo" },
  { value: "P01", label: "P01 - Por definir" },
]

const schema = z.object({
  concepto_facturacion: z.string().optional(),
  email_facturacion: z.string().email("Email inválido").optional().or(z.literal("")),
  metodo_pago_sat: z.string().optional(),
  forma_pago_sat: z.string().optional(),
  uso_cfdi: z.string().optional(),
  facturacion_programada: z.boolean(),
  frecuencia_facturacion: z.enum(["semanal", "quincenal", "mensual"]).optional(),
  dia_facturacion: z.number().int().min(1).max(31).optional(),
  dias_credito: z.number().int().min(0),
})
type FormData = z.infer<typeof schema>

interface Props {
  clienteId: string
  onNext: () => void
  onPrev: () => void
}

const inputCls = (hasError = false) =>
  cn(
    "w-full rounded-md border bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground",
    "focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent transition",
    hasError ? "border-destructive" : "border-input"
  )

export default function Step4ConfigComercial({ clienteId, onNext, onPrev }: Props) {
  const { data: cliente } = useQuery({
    queryKey: ["cliente", clienteId],
    queryFn: () => clientesApi.obtener(clienteId),
  })

  const cf = cliente?.config_facturacion

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      concepto_facturacion: cf?.concepto_facturacion ?? "",
      email_facturacion: cf?.email_facturacion ?? "",
      metodo_pago_sat: cf?.metodo_pago_sat ?? "",
      forma_pago_sat: cf?.forma_pago_sat ?? "",
      uso_cfdi: cf?.uso_cfdi ?? "",
      facturacion_programada: cf?.facturacion_programada ?? false,
      frecuencia_facturacion: (cf?.frecuencia_facturacion as "semanal" | "quincenal" | "mensual" | undefined) ?? undefined,
      dia_facturacion: cf?.dia_facturacion ?? undefined,
      dias_credito: cf?.dias_credito ?? 0,
    },
  })

  const facturacionProgramada = watch("facturacion_programada")

  const guardar = useMutation({
    mutationFn: (values: FormData) =>
      catalogosApi.actualizarConfigFacturacion(clienteId, {
        concepto_facturacion: values.concepto_facturacion || undefined,
        email_facturacion: values.email_facturacion || undefined,
        metodo_pago_sat: values.metodo_pago_sat || undefined,
        forma_pago_sat: values.forma_pago_sat || undefined,
        uso_cfdi: values.uso_cfdi || undefined,
        facturacion_programada: values.facturacion_programada,
        frecuencia_facturacion: values.frecuencia_facturacion || undefined,
        dia_facturacion: values.facturacion_programada ? values.dia_facturacion : undefined,
        dias_credito: values.dias_credito,
      }),
    onSuccess: onNext,
  })

  return (
    <form onSubmit={handleSubmit((v: FormData) => guardar.mutate(v))} className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-foreground">Configuración Comercial</h2>
        <p className="text-sm text-muted-foreground mt-0.5">
          Datos para facturación y condiciones de pago. Puedes saltar y configurar después.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {/* Concepto facturación */}
        <div className="sm:col-span-2 space-y-1.5">
          <label className="text-sm font-medium text-foreground">Concepto de Facturación</label>
          <input
            {...register("concepto_facturacion")}
            placeholder="Ej: Venta de llantas y servicios automotrices"
            className={inputCls()}
          />
        </div>

        {/* Email facturación */}
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground">Email para Facturas</label>
          <input
            {...register("email_facturacion")}
            type="email"
            placeholder="facturacion@empresa.com"
            className={inputCls(!!errors.email_facturacion)}
          />
          {errors.email_facturacion && (
            <p className="text-xs text-destructive">{errors.email_facturacion.message}</p>
          )}
        </div>

        {/* Días crédito */}
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground">Días de Crédito</label>
          <input
            {...register("dias_credito", { valueAsNumber: true })}
            type="number"
            min={0}
            placeholder="0"
            className={inputCls(!!errors.dias_credito)}
          />
          {errors.dias_credito && (
            <p className="text-xs text-destructive">{errors.dias_credito.message}</p>
          )}
        </div>

        {/* Método pago SAT */}
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground">Método de Pago (SAT)</label>
          <select {...register("metodo_pago_sat")} className={cn(inputCls(), "cursor-pointer")}>
            <option value="">Seleccionar...</option>
            {METODOS_PAGO.map((m) => (
              <option key={m.value} value={m.value}>{m.label}</option>
            ))}
          </select>
        </div>

        {/* Forma pago SAT */}
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground">Forma de Pago (SAT)</label>
          <select {...register("forma_pago_sat")} className={cn(inputCls(), "cursor-pointer")}>
            <option value="">Seleccionar...</option>
            {FORMAS_PAGO.map((f) => (
              <option key={f.value} value={f.value}>{f.label}</option>
            ))}
          </select>
        </div>

        {/* Uso CFDI */}
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-foreground">Uso de CFDI</label>
          <select {...register("uso_cfdi")} className={cn(inputCls(), "cursor-pointer")}>
            <option value="">Seleccionar...</option>
            {USOS_CFDI.map((u) => (
              <option key={u.value} value={u.value}>{u.label}</option>
            ))}
          </select>
        </div>

        {/* Facturación programada */}
        <div className="sm:col-span-2 space-y-3">
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              {...register("facturacion_programada")}
              className="h-4 w-4 accent-primary-400 rounded"
            />
            <span className="text-sm font-medium text-foreground">Facturación programada automática</span>
          </label>

          {facturacionProgramada && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pl-6 border-l-2 border-primary-400/40">
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-foreground">Frecuencia</label>
                <select {...register("frecuencia_facturacion")} className={cn(inputCls(), "cursor-pointer")}>
                  <option value="">Seleccionar...</option>
                  <option value="semanal">Semanal</option>
                  <option value="quincenal">Quincenal</option>
                  <option value="mensual">Mensual</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-foreground">Día de facturación</label>
                <input
                  {...register("dia_facturacion", { valueAsNumber: true })}
                  type="number"
                  min={1}
                  max={31}
                  placeholder="1-31"
                  className={inputCls(!!errors.dia_facturacion)}
                />
                {errors.dia_facturacion && (
                  <p className="text-xs text-destructive">{errors.dia_facturacion.message}</p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {guardar.error && (
        <div className="rounded-md bg-destructive/10 border border-destructive/20 px-3 py-2">
          <p className="text-sm text-destructive">{(guardar.error as Error).message}</p>
        </div>
      )}

      <div className="flex justify-between pt-2">
        <button
          type="button"
          onClick={onPrev}
          className="flex items-center gap-1.5 rounded-md border border-border px-4 py-2.5 text-sm font-medium text-foreground hover:bg-muted transition-colors"
        >
          <ChevronLeft size={16} /> Anterior
        </button>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onNext}
            className="rounded-md border border-border px-4 py-2.5 text-sm font-medium text-muted-foreground hover:bg-muted transition-colors"
          >
            Omitir
          </button>
          <button
            type="submit"
            disabled={guardar.isPending}
            className={cn(
              "flex items-center gap-2 rounded-md bg-primary-400 px-5 py-2.5 text-sm font-semibold text-black hover:bg-primary-500 transition-colors",
              guardar.isPending && "opacity-70 cursor-not-allowed"
            )}
          >
            {guardar.isPending && <Loader2 size={16} className="animate-spin" />}
            Guardar y continuar <ChevronRight size={16} />
          </button>
        </div>
      </div>
    </form>
  )
}
