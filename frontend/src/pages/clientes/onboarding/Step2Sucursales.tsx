import { useState } from "react"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { Plus, Trash2, ChevronLeft, ChevronRight, Loader2, MapPin, AlertCircle } from "lucide-react"
import { cn, getApiErrorMsg } from "@/lib/utils"
import { sucursalesApi } from "@/api/sucursales"

const schema = z.object({
  nombre_sucursal: z.string().min(1, "Requerido"),
  es_matriz: z.boolean(),
  calle: z.string().min(1, "Requerido"),
  numero_exterior: z.string().optional(),
  colonia: z.string().optional(),
  codigo_postal: z.string().refine((v) => !v || /^\d{5}$/.test(v), "5 dígitos").optional(),
  ciudad: z.string().optional(),
  estado: z.string().optional(),
  notas: z.string().optional(),
})
type FormData = z.infer<typeof schema>

interface Props {
  clienteId: string
  onNext: () => void
  onPrev: () => void
}

const ESTADOS_MX = [
  "Aguascalientes", "Baja California", "Baja California Sur", "Campeche",
  "Chiapas", "Chihuahua", "Ciudad de México", "Coahuila", "Colima", "Durango",
  "Estado de México", "Guanajuato", "Guerrero", "Hidalgo", "Jalisco",
  "Michoacán", "Morelos", "Nayarit", "Nuevo León", "Oaxaca", "Puebla",
  "Querétaro", "Quintana Roo", "San Luis Potosí", "Sinaloa", "Sonora",
  "Tabasco", "Tamaulipas", "Tlaxcala", "Veracruz", "Yucatán", "Zacatecas",
]

const inputCls = (hasError = false) =>
  cn(
    "w-full rounded-md border bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground",
    "focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent transition",
    hasError ? "border-destructive" : "border-input"
  )

export default function Step2Sucursales({ clienteId, onNext, onPrev }: Props) {
  const [showForm, setShowForm] = useState(false)
  const [errorPopup, setErrorPopup] = useState<string | null>(null)
  const qc = useQueryClient()

  const { data, isLoading } = useQuery({
    queryKey: ["sucursales", clienteId],
    queryFn: () => sucursalesApi.listar({ cliente_id: clienteId, size: 50 }),
  })

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { es_matriz: false },
  })

  const crear = useMutation({
    mutationFn: (values: FormData) =>
      sucursalesApi.crear(clienteId, {
        nombre_sucursal: values.nombre_sucursal,
        es_matriz: values.es_matriz,
        notas: values.notas || undefined,
        direccion: {
          calle: values.calle,
          numero_exterior: values.numero_exterior || undefined,
          colonia: values.colonia || undefined,
          codigo_postal: values.codigo_postal || undefined,
          ciudad: values.ciudad || undefined,
          estado: values.estado || undefined,
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["sucursales", clienteId] })
      reset()
      setShowForm(false)
    },
    onError: (e: unknown) => setErrorPopup(getApiErrorMsg(e)),
  })

  const eliminar = useMutation({
    mutationFn: (id: string) => sucursalesApi.desactivar(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["sucursales", clienteId] }),
  })

  const sucursales = data?.items ?? []

  return (
    <div className="space-y-5">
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
        <h2 className="text-lg font-semibold text-foreground">Sucursales</h2>
        <p className="text-sm text-muted-foreground mt-0.5">
          Registra las ubicaciones del cliente. Puedes agregar más después.
        </p>
      </div>

      {/* Lista */}
      {isLoading ? (
        <div className="flex justify-center py-6">
          <Loader2 className="animate-spin text-muted-foreground" size={24} />
        </div>
      ) : sucursales.length === 0 && !showForm ? (
        <div className="rounded-lg border-2 border-dashed border-border py-10 text-center">
          <MapPin className="mx-auto mb-2 text-muted-foreground" size={28} />
          <p className="text-sm text-muted-foreground">No hay sucursales. Agrega al menos una.</p>
        </div>
      ) : (
        sucursales.length > 0 && (
          <div className="rounded-lg border border-border overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 border-b border-border">
                <tr>
                  <th className="px-4 py-2.5 text-left font-medium text-muted-foreground">Nombre</th>
                  <th className="px-4 py-2.5 text-left font-medium text-muted-foreground hidden sm:table-cell">Tipo</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody>
                {sucursales.map((s) => (
                  <tr key={s.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-2.5 font-medium text-foreground">{s.nombre_sucursal}</td>
                    <td className="px-4 py-2.5 hidden sm:table-cell">
                      {s.es_matriz ? (
                        <span className="inline-flex rounded-full bg-primary-400/20 text-primary-600 dark:text-primary-400 px-2 py-0.5 text-xs font-medium">
                          Matriz
                        </span>
                      ) : (
                        <span className="text-muted-foreground text-xs">Sucursal</span>
                      )}
                    </td>
                    <td className="px-2">
                      <button
                        onClick={() => eliminar.mutate(s.id)}
                        disabled={eliminar.isPending}
                        className="flex h-8 w-8 items-center justify-center rounded text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {/* Formulario inline */}
      {showForm && (
        <form
          onSubmit={handleSubmit((v) => crear.mutate(v))}
          className="rounded-lg border border-primary-400/40 bg-primary-400/5 p-4 space-y-4"
        >
          <h3 className="text-sm font-semibold text-foreground">Nueva sucursal</h3>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                Nombre <span className="text-destructive">*</span>
              </label>
              <input {...register("nombre_sucursal")} placeholder="Ej: Sucursal Centro" className={inputCls(!!errors.nombre_sucursal)} />
              {errors.nombre_sucursal && <p className="text-xs text-destructive">{errors.nombre_sucursal.message}</p>}
            </div>

            <div className="flex items-end gap-2 pb-0.5">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input type="checkbox" {...register("es_matriz")} className="h-4 w-4 accent-primary-400 rounded" />
                <span className="text-sm text-foreground">Es la sede principal (Matriz)</span>
              </label>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                Calle <span className="text-destructive">*</span>
              </label>
              <input {...register("calle")} placeholder="Av. Insurgentes 123" className={inputCls(!!errors.calle)} />
              {errors.calle && <p className="text-xs text-destructive">{errors.calle.message}</p>}
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">Núm. Exterior</label>
              <input {...register("numero_exterior")} placeholder="123" className={inputCls()} />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">Colonia</label>
              <input {...register("colonia")} placeholder="Col. Centro" className={inputCls()} />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">C.P.</label>
              <input {...register("codigo_postal")} placeholder="00000" maxLength={5} className={inputCls(!!errors.codigo_postal)} />
              {errors.codigo_postal && <p className="text-xs text-destructive">{errors.codigo_postal.message}</p>}
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">Ciudad</label>
              <input {...register("ciudad")} placeholder="Monterrey" className={inputCls()} />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">Estado</label>
              <select {...register("estado")} className={cn(inputCls(), "cursor-pointer")}>
                <option value="">Seleccionar...</option>
                {ESTADOS_MX.map((e) => (
                  <option key={e} value={e}>{e}</option>
                ))}
              </select>
            </div>
          </div>

          {crear.error && (
            <p className="text-xs text-destructive">{(crear.error as Error).message}</p>
          )}

          <div className="flex gap-2 justify-end">
            <button
              type="button"
              onClick={() => { setShowForm(false); reset() }}
              className="rounded-md px-4 py-2 text-sm text-muted-foreground hover:bg-muted transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={crear.isPending}
              className="flex items-center gap-1.5 rounded-md bg-secondary-600 px-4 py-2 text-sm font-medium text-white hover:bg-secondary-700 transition-colors disabled:opacity-70"
            >
              {crear.isPending && <Loader2 size={14} className="animate-spin" />}
              Guardar sucursal
            </button>
          </div>
        </form>
      )}

      {!showForm && (
        <button
          onClick={() => setShowForm(true)}
          className="flex items-center gap-2 text-sm font-medium text-secondary-600 hover:text-secondary-700 transition-colors"
        >
          <Plus size={16} /> Agregar sucursal
        </button>
      )}

      {/* Navegación */}
      <div className="flex justify-between pt-2">
        <button
          onClick={onPrev}
          className="flex items-center gap-1.5 rounded-md border border-border px-4 py-2.5 text-sm font-medium text-foreground hover:bg-muted transition-colors"
        >
          <ChevronLeft size={16} /> Anterior
        </button>
        <button
          onClick={onNext}
          className="flex items-center gap-2 rounded-md bg-primary-400 px-5 py-2.5 text-sm font-semibold text-black hover:bg-primary-500 transition-colors"
        >
          Siguiente <ChevronRight size={16} />
        </button>
      </div>
    </div>
  )
}
