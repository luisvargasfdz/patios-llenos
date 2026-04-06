import { useState } from "react"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { Plus, Trash2, ChevronLeft, ChevronRight, Loader2, Users, AlertCircle, Building2 } from "lucide-react"
import { cn, getApiErrorMsg } from "@/lib/utils"
import { agentesApi } from "@/api/agentes"
import { sucursalesApi } from "@/api/sucursales"

const schema = z.object({
  nombre: z.string().min(1, "Requerido"),
  telefono: z
    .string()
    .refine((v) => !v || /^\d{10}$/.test(v.replace(/\D/g, "")), "Debe tener 10 dígitos")
    .optional(),
  email: z.string().email("Email inválido").optional().or(z.literal("")),
  puesto: z.string().optional(),
  notas: z.string().optional(),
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

export default function Step3Agentes({ clienteId, onNext, onPrev }: Props) {
  const [showForm, setShowForm] = useState(false)
  const [errorPopup, setErrorPopup] = useState<string | null>(null)
  const [selectedSucursalIds, setSelectedSucursalIds] = useState<string[]>([])
  const qc = useQueryClient()

  const { data, isLoading } = useQuery({
    queryKey: ["agentes", clienteId],
    queryFn: () => agentesApi.listar({ cliente_id: clienteId, size: 50 }),
  })

  const { data: sucursalesData } = useQuery({
    queryKey: ["sucursales", clienteId],
    queryFn: () => sucursalesApi.listar({ cliente_id: clienteId, size: 100 }),
  })
  const sucursales = sucursalesData?.items ?? []

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormData>({ resolver: zodResolver(schema) })

  const crear = useMutation({
    mutationFn: (values: FormData) =>
      agentesApi.crear(clienteId, {
        nombre: values.nombre,
        telefono: values.telefono || undefined,
        email: values.email || undefined,
        puesto: values.puesto || undefined,
        notas: values.notas || undefined,
        sucursal_ids: selectedSucursalIds,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["agentes", clienteId] })
      reset()
      setSelectedSucursalIds([])
      setShowForm(false)
    },
    onError: (e: unknown) => setErrorPopup(getApiErrorMsg(e)),
  })

  const eliminar = useMutation({
    mutationFn: (id: string) => agentesApi.desactivar(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["agentes", clienteId] }),
  })

  const agentes = data?.items ?? []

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
        <h2 className="text-lg font-semibold text-foreground">Agentes de Ventas</h2>
        <p className="text-sm text-muted-foreground mt-0.5">
          Personas de contacto del cliente. Puedes agregar más después.
        </p>
      </div>

      {/* Lista */}
      {isLoading ? (
        <div className="flex justify-center py-6">
          <Loader2 className="animate-spin text-muted-foreground" size={24} />
        </div>
      ) : agentes.length === 0 && !showForm ? (
        <div className="rounded-lg border-2 border-dashed border-border py-10 text-center">
          <Users className="mx-auto mb-2 text-muted-foreground" size={28} />
          <p className="text-sm text-muted-foreground">No hay agentes registrados. Este paso es opcional.</p>
        </div>
      ) : (
        agentes.length > 0 && (
          <div className="rounded-lg border border-border overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 border-b border-border">
                <tr>
                  <th className="px-4 py-2.5 text-left font-medium text-muted-foreground">Nombre</th>
                  <th className="px-4 py-2.5 text-left font-medium text-muted-foreground hidden sm:table-cell">
                    Contacto
                  </th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody>
                {agentes.map((a) => (
                  <tr key={a.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-foreground">{a.nombre}</p>
                      {a.puesto && <p className="text-xs text-muted-foreground">{a.puesto}</p>}
                    </td>
                    <td className="px-4 py-2.5 hidden sm:table-cell">
                      <div className="text-xs text-muted-foreground space-y-0.5">
                        {a.telefono && <p>{a.telefono}</p>}
                        {a.email && <p>{a.email}</p>}
                      </div>
                    </td>
                    <td className="px-2">
                      <button
                        onClick={() => eliminar.mutate(a.id)}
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
          <h3 className="text-sm font-semibold text-foreground">Nuevo agente</h3>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                Nombre <span className="text-destructive">*</span>
              </label>
              <input {...register("nombre")} placeholder="Juan Pérez" className={inputCls(!!errors.nombre)} />
              {errors.nombre && <p className="text-xs text-destructive">{errors.nombre.message}</p>}
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">Puesto</label>
              <input {...register("puesto")} placeholder="Gerente de ventas" className={inputCls()} />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">Teléfono</label>
              <input
                {...register("telefono")}
                placeholder="8112345678"
                maxLength={10}
                className={inputCls(!!errors.telefono)}
              />
              {errors.telefono && <p className="text-xs text-destructive">{errors.telefono.message}</p>}
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">Email</label>
              <input
                {...register("email")}
                type="email"
                placeholder="juan@empresa.com"
                className={inputCls(!!errors.email)}
              />
              {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
            </div>
          </div>

          {sucursales.length > 0 && (
            <div className="space-y-2">
              <label className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                <Building2 size={13} /> Sucursales asignadas
              </label>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {sucursales.map((s) => (
                  <label
                    key={s.id}
                    className={cn(
                      "flex items-center gap-2 rounded-md border px-3 py-2 text-sm cursor-pointer transition-colors",
                      selectedSucursalIds.includes(s.id)
                        ? "border-primary-400 bg-primary-400/10 text-foreground"
                        : "border-border bg-background text-muted-foreground hover:border-primary-400/50"
                    )}
                  >
                    <input
                      type="checkbox"
                      className="accent-primary-400"
                      checked={selectedSucursalIds.includes(s.id)}
                      onChange={(e) =>
                        setSelectedSucursalIds((prev) =>
                          e.target.checked ? [...prev, s.id] : prev.filter((id) => id !== s.id)
                        )
                      }
                    />
                    <span className="truncate">{s.nombre_sucursal}</span>
                    {s.es_matriz && (
                      <span className="ml-auto shrink-0 rounded-full bg-secondary-600/15 px-1.5 py-0.5 text-[10px] font-medium text-secondary-600">
                        Matriz
                      </span>
                    )}
                  </label>
                ))}
              </div>
            </div>
          )}

          {crear.error && (
            <p className="text-xs text-destructive">{(crear.error as Error).message}</p>
          )}

          <div className="flex gap-2 justify-end">
            <button
              type="button"
              onClick={() => { setShowForm(false); reset(); setSelectedSucursalIds([]) }}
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
              Guardar agente
            </button>
          </div>
        </form>
      )}

      {!showForm && (
        <button
          onClick={() => setShowForm(true)}
          className="flex items-center gap-2 text-sm font-medium text-secondary-600 hover:text-secondary-700 transition-colors"
        >
          <Plus size={16} /> Agregar agente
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
