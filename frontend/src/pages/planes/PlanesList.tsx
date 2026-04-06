import { useState, useEffect } from "react"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import * as Dialog from "@radix-ui/react-dialog"
import {
  Search, PlusCircle, ChevronLeft, ChevronRight,
  Loader2, X, Edit, PackageCheck, CheckCircle2, XCircle, AlertCircle, Trash2,
} from "lucide-react"
import { cn, parseApiErrors, getApiErrorMsg } from "@/lib/utils"
import { planesApi, type Plan, type PlanCreatePayload, type PlanUpdatePayload } from "@/api/planes"
import { useAuth } from "@/contexts/AuthContext"

export default function PlanesList() {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  const [busqueda, setBusqueda] = useState("")
  const [page, setPage] = useState(1)
  const [query, setQuery] = useState("")

  const [selectedPlan, setSelectedPlan] = useState<Plan | null>(null)
  const [editPlan, setEditPlan] = useState<Plan | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const [guardadoOk, setGuardadoOk] = useState(false)
  const [guardadoError, setGuardadoError] = useState<string | null>(null)
  const [modalFieldErrors, setModalFieldErrors] = useState<Record<string, string>>({})

  const isAdmin = user?.rol === "admin"

  // Debounce 400ms
  useEffect(() => {
    const t = setTimeout(() => { setQuery(busqueda); setPage(1) }, 400)
    return () => clearTimeout(t)
  }, [busqueda])

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ["planes", "list", query, page],
    queryFn: () => planesApi.listar({ busqueda: query || undefined, page, size: 20 }),
    placeholderData: (prev) => prev,
  })

  const crearMutation = useMutation({
    mutationFn: planesApi.crear,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["planes"] })
      setCreateOpen(false)
      setGuardadoOk(true)
      setGuardadoError(null)
      setModalFieldErrors({})
      setTimeout(() => setGuardadoOk(false), 3000)
    },
    onError: (e: unknown) => {
      setModalFieldErrors(parseApiErrors(e))
      setGuardadoError(getApiErrorMsg(e))
    },
  })

  const eliminarMutation = useMutation({
    mutationFn: (id: string) => planesApi.desactivar(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["planes"] })
      setSelectedPlan(null)
      setConfirmDelete(false)
      setGuardadoOk(true)
      setGuardadoError(null)
      setTimeout(() => setGuardadoOk(false), 3000)
    },
    onError: () => {
      setGuardadoError("Error al eliminar el plan. Intenta de nuevo.")
      setConfirmDelete(false)
    },
  })

  const actualizarMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: PlanUpdatePayload }) =>
      planesApi.actualizar(id, data),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["planes"] })
      setEditPlan(null)
      if (selectedPlan?.id === updated.id) setSelectedPlan(updated)
      setGuardadoOk(true)
      setGuardadoError(null)
      setModalFieldErrors({})
      setTimeout(() => setGuardadoOk(false), 3000)
    },
    onError: (e: unknown) => {
      setModalFieldErrors(parseApiErrors(e))
      setGuardadoError(getApiErrorMsg(e))
    },
  })

  const items = data?.items ?? []
  const total = data?.total ?? 0
  const pages = data?.pages ?? 1
  const activos = items.filter((p) => p.activo).length
  const inactivos = items.filter((p) => !p.activo).length

  return (
    <div className="space-y-6">

      {/* ── Header de página ── */}
      <div className="flex items-center gap-2">
        <h1 className="text-xl font-medium text-gray-900">Planes</h1>
        {total > 0 && (
          <span className="text-sm text-gray-500">{total} registros</span>
        )}
      </div>

      {/* ── Cards de estadísticas ── */}
      <div className="flex gap-4">
        <div className="flex items-center gap-3 bg-gray-50 px-4 py-3 rounded-xl">
          <div className="w-10 h-10 rounded-lg bg-pl-gray-100 flex items-center justify-center">
            <PackageCheck size={18} className="text-pl-gray-600" />
          </div>
          <div>
            <p className="text-xl font-medium text-gray-900">{total}</p>
            <p className="text-xs text-gray-500">Total planes</p>
          </div>
        </div>
        <div className="flex items-center gap-3 bg-gray-50 px-4 py-3 rounded-xl">
          <div className="w-10 h-10 rounded-lg bg-green-100 flex items-center justify-center">
            <CheckCircle2 size={18} className="text-green-600" />
          </div>
          <div>
            <p className="text-xl font-medium text-gray-900">{activos}</p>
            <p className="text-xs text-gray-500">Activos</p>
          </div>
        </div>
        <div className="flex items-center gap-3 bg-gray-50 px-4 py-3 rounded-xl">
          <div className="w-10 h-10 rounded-lg bg-gray-100 flex items-center justify-center">
            <XCircle size={18} className="text-gray-400" />
          </div>
          <div>
            <p className="text-xl font-medium text-gray-900">{inactivos}</p>
            <p className="text-xs text-gray-500">Inactivos</p>
          </div>
        </div>
      </div>

      {/* ── Barra de búsqueda + acciones ── */}
      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por nombre..."
            className="w-full bg-gray-50 border border-gray-200 rounded-lg pl-10 pr-4 py-2.5 text-sm text-gray-700 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-pl-red/20 focus:bg-white focus:border-pl-red/30 transition"
          />
        </div>
        <button
          type="button"
          onClick={() => { setBusqueda(""); setPage(1) }}
          disabled={!busqueda}
          className="flex items-center gap-1.5 border border-gray-200 text-gray-500 px-3 py-2.5 rounded-lg text-sm hover:bg-gray-50 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
        >
          <X size={14} />
          Limpiar filtro
        </button>
        {isAdmin && (
          <div className="ml-auto">
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="flex items-center gap-2 bg-pl-red text-white px-4 py-2.5 rounded-lg text-sm font-medium hover:bg-pl-red-hover transition-colors"
            >
              <PlusCircle size={15} />
              + Nuevo Plan
            </button>
          </div>
        )}
      </div>

      {/* ── Tabla ── */}
      <div className="border border-gray-100 rounded-xl overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="animate-spin text-gray-300" size={28} />
          </div>
        ) : items.length === 0 ? (
          <div className="py-16 text-center text-gray-400">
            <p className="text-sm">No se encontraron planes{query && ` para "${query}"`}.</p>
            {isAdmin && (
              <button
                onClick={() => setCreateOpen(true)}
                className="mt-2 text-sm text-pl-red hover:underline"
              >
                + Crear nuevo plan
              </button>
            )}
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50/80">
              <tr>
                <th className="px-6 py-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">Nombre</th>
                <th className="px-6 py-4 text-center text-xs font-medium text-gray-500 uppercase tracking-wide hidden md:table-cell">Descripción</th>
                <th className="px-6 py-4 text-center text-xs font-medium text-gray-500 uppercase tracking-wide">Precio</th>
                <th className="px-6 py-4 text-center text-xs font-medium text-gray-500 uppercase tracking-wide">Estado</th>
              </tr>
            </thead>
            <tbody className={cn(isFetching && "opacity-60 transition-opacity")}>
              {items.map((p) => (
                <tr
                  key={p.id}
                  onClick={() => setSelectedPlan(p)}
                  className="border-t border-gray-100 hover:bg-gray-50 cursor-pointer transition-colors"
                >
                  <td className="px-6 py-4">
                    <p className="font-medium text-gray-900">{p.nombre}</p>
                  </td>
                  <td className="px-6 py-4 text-gray-500 hidden md:table-cell text-center">
                    {p.descripcion ?? <span className="text-gray-300">—</span>}
                  </td>
                  <td className="px-6 py-4 text-center font-medium text-gray-800">
                    {new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(p.precio)}
                  </td>
                  <td className="px-6 py-4 text-center">
                    <span className={cn(
                      "inline-flex items-center px-3 py-1 rounded-full text-xs font-medium",
                      p.activo ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-600"
                    )}>
                      {p.activo ? "Activo" : "Inactivo"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* ── Paginación ── */}
      {pages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <p className="text-gray-400">Página {page} de {pages}</p>
          <div className="flex gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="flex items-center gap-1 border border-gray-200 text-gray-600 px-3 py-1.5 rounded-lg hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft size={14} /> Anterior
            </button>
            <button
              onClick={() => setPage((p) => Math.min(pages, p + 1))}
              disabled={page === pages}
              className="flex items-center gap-1 border border-gray-200 text-gray-600 px-3 py-1.5 rounded-lg hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Siguiente <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}

      {/* ── Modal: Detalle del plan ── */}
      <Dialog.Root open={!!selectedPlan} onOpenChange={(open) => { if (!open) { setSelectedPlan(null); setConfirmDelete(false) } }}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-full max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-xl border border-gray-100 bg-white shadow-xl data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95">
            {selectedPlan && (
              <>
                {/* Header */}
                <div className="flex items-start justify-between gap-4 border-b border-gray-100 px-6 py-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center shrink-0">
                      <PackageCheck size={18} className="text-pl-gray-600" />
                    </div>
                    <div>
                      <Dialog.Title className="text-base font-semibold text-gray-900">
                        {selectedPlan.nombre}
                      </Dialog.Title>
                      <Dialog.Description className="text-xs text-gray-400 mt-0.5">
                        Creado el {new Date(selectedPlan.created_at).toLocaleDateString("es-MX")}
                      </Dialog.Description>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={cn(
                      "inline-flex items-center rounded-full px-3 py-1 text-xs font-medium",
                      selectedPlan.activo ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-600"
                    )}>
                      {selectedPlan.activo ? "Activo" : "Inactivo"}
                    </span>
                    <Dialog.Close className="rounded-lg p-1 text-gray-400 hover:bg-gray-50 hover:text-gray-700 transition-colors">
                      <X size={16} />
                    </Dialog.Close>
                  </div>
                </div>

                {/* Body */}
                <div className="px-6 py-5 space-y-5">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-3">
                      Información del plan
                    </p>
                    <div className="grid grid-cols-2 gap-x-6 gap-y-3">
                      <Field label="Nombre" value={selectedPlan.nombre} />
                      <Field
                        label="Precio"
                        value={new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(selectedPlan.precio)}
                      />
                      {selectedPlan.descripcion && (
                        <div className="col-span-2">
                          <Field label="Descripción" value={selectedPlan.descripcion} />
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Footer */}
                <div className="flex items-center justify-between border-t border-gray-100 px-6 py-4">
                  {isAdmin && confirmDelete ? (
                    <div className="flex items-center gap-3 w-full">
                      <p className="text-sm text-gray-600 flex-1">
                        ¿Desactivar el plan <span className="font-semibold">{selectedPlan.nombre}</span>?
                      </p>
                      <button
                        onClick={() => setConfirmDelete(false)}
                        disabled={eliminarMutation.isPending}
                        className="border border-gray-200 text-gray-600 px-3 py-2 rounded-lg text-sm hover:bg-gray-50 transition-colors disabled:opacity-50"
                      >
                        Cancelar
                      </button>
                      <button
                        onClick={() => eliminarMutation.mutate(selectedPlan.id)}
                        disabled={eliminarMutation.isPending}
                        className="flex items-center gap-2 bg-red-600 text-white px-3 py-2 rounded-lg text-sm font-medium hover:bg-red-700 transition-colors disabled:opacity-50"
                      >
                        {eliminarMutation.isPending
                          ? <Loader2 size={13} className="animate-spin" />
                          : <Trash2 size={13} />}
                        Confirmar
                      </button>
                    </div>
                  ) : (
                    <>
                      <div>
                        {isAdmin && selectedPlan.activo && (
                          <button
                            onClick={() => setConfirmDelete(true)}
                            className="inline-flex items-center gap-2 text-red-600 border border-red-200 px-4 py-2 rounded-lg text-sm font-medium hover:bg-red-50 transition-colors"
                          >
                            <Trash2 size={14} />
                            Eliminar
                          </button>
                        )}
                      </div>
                      <div className="flex gap-2">
                        {isAdmin && (
                          <button
                            onClick={() => { setEditPlan(selectedPlan); setSelectedPlan(null) }}
                            className="inline-flex items-center gap-2 border border-gray-200 text-gray-600 px-4 py-2 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors"
                          >
                            <Edit size={14} />
                            Editar
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* ── Modal: Crear plan ── */}
      <PlanFormModal
        open={createOpen}
        onOpenChange={(open) => { setCreateOpen(open); if (!open) setModalFieldErrors({}) }}
        title="Nuevo plan"
        onSubmit={(data) => crearMutation.mutate(data as PlanCreatePayload)}
        isPending={crearMutation.isPending}
        fieldErrors={modalFieldErrors}
        onClearFieldError={(f) => setModalFieldErrors(prev => { const n = { ...prev }; delete n[f]; return n })}
      />

      {/* ── Modal: Editar plan ── */}
      <PlanFormModal
        open={!!editPlan}
        onOpenChange={(open) => { if (!open) { setEditPlan(null); setModalFieldErrors({}) } }}
        title="Editar plan"
        defaultValues={editPlan ?? undefined}
        onSubmit={(data) => actualizarMutation.mutate({ id: editPlan!.id, data })}
        isPending={actualizarMutation.isPending}
        isEdit
        fieldErrors={modalFieldErrors}
        onClearFieldError={(f) => setModalFieldErrors(prev => { const n = { ...prev }; delete n[f]; return n })}
      />

      {/* Overlay: guardando */}
      {(crearMutation.isPending || actualizarMutation.isPending || eliminarMutation.isPending) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="flex items-center gap-3 rounded-xl border border-gray-100 bg-white px-6 py-4 shadow-xl">
            <Loader2 size={20} className="animate-spin text-pl-red" />
            <span className="text-sm font-medium text-gray-800">
              {crearMutation.isPending ? "Creando plan…" : eliminarMutation.isPending ? "Eliminando plan…" : "Guardando cambios…"}
            </span>
          </div>
        </div>
      )}

      {/* Toast: guardado correctamente */}
      {guardadoOk && (
        <div className="fixed top-6 right-6 z-[9999] flex items-center gap-2.5 rounded-xl border border-green-500/30 bg-green-500/10 px-5 py-3.5 shadow-lg backdrop-blur-sm">
          <CheckCircle2 size={18} className="text-green-500" />
          <span className="text-sm font-medium text-green-700">Plan guardado correctamente</span>
        </div>
      )}

      {/* Toast: error al guardar */}
      {guardadoError && (
        <div
          className="fixed top-6 right-6 z-[9999] flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 px-5 py-3.5 shadow-lg backdrop-blur-sm max-w-sm cursor-pointer"
          onClick={() => setGuardadoError(null)}
        >
          <AlertCircle size={18} className="text-red-500 shrink-0 mt-0.5" />
          <span className="text-sm font-medium text-red-700">{guardadoError}</span>
        </div>
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────
// Modal reutilizable para crear / editar
// ─────────────────────────────────────────────────────────────
interface PlanFormModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  defaultValues?: Partial<Plan>
  onSubmit: (data: PlanCreatePayload | PlanUpdatePayload) => void
  isPending: boolean
  isEdit?: boolean
  fieldErrors?: Record<string, string>
  onClearFieldError?: (field: string) => void
}

function PlanFormModal({ open, onOpenChange, title, defaultValues, onSubmit, isPending, isEdit, fieldErrors = {}, onClearFieldError }: PlanFormModalProps) {
  const [nombre, setNombre] = useState(defaultValues?.nombre ?? "")
  const [descripcion, setDescripcion] = useState(defaultValues?.descripcion ?? "")
  const [precio, setPrecio] = useState(defaultValues?.precio?.toString() ?? "")
  const [activo, setActivo] = useState(defaultValues?.activo ?? true)

  useEffect(() => {
    setNombre(defaultValues?.nombre ?? "")
    setDescripcion(defaultValues?.descripcion ?? "")
    setPrecio(defaultValues?.precio?.toString() ?? "")
    setActivo(defaultValues?.activo ?? true)
  }, [defaultValues, open])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    onSubmit({
      nombre: nombre.trim(),
      descripcion: descripcion.trim() || undefined,
      precio: parseInt(precio, 10),
      activo,
    })
  }

  const isValid = nombre.trim().length > 0 && precio.trim().length > 0 && !isNaN(parseInt(precio, 10)) && Number.isInteger(Number(precio))

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-full max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl border border-gray-100 bg-white shadow-xl data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95">
          <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
            <Dialog.Title className="text-base font-semibold text-gray-900 flex items-center gap-2">
              <PackageCheck size={16} className="text-pl-red" />
              {title}
            </Dialog.Title>
            <Dialog.Close className="rounded-lg p-1 text-gray-400 hover:bg-gray-50 hover:text-gray-700 transition-colors">
              <X size={16} />
            </Dialog.Close>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="px-6 py-5 space-y-4">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-gray-600 mb-1.5">
                  Nombre <span className="text-pl-red">*</span>
                </label>
                <input
                  value={nombre}
                  onChange={(e) => { setNombre(e.target.value); onClearFieldError?.("nombre") }}
                  placeholder="Ej. Básico, Pro, Enterprise"
                  className={cn("w-full bg-gray-50 border rounded-lg px-3 py-2.5 text-sm text-gray-700 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:bg-white transition", fieldErrors.nombre ? "border-red-400 focus:ring-red-300" : "border-gray-200 focus:ring-pl-red/20 focus:border-pl-red/30")}
                />
                {fieldErrors.nombre && <p className="text-xs text-red-600">{fieldErrors.nombre}</p>}
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-gray-600 mb-1.5">Descripción</label>
                <textarea
                  value={descripcion}
                  onChange={(e) => { setDescripcion(e.target.value); onClearFieldError?.("descripcion") }}
                  placeholder="Descripción opcional del plan..."
                  rows={3}
                  className={cn("w-full bg-gray-50 border rounded-lg px-3 py-2.5 text-sm text-gray-700 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:bg-white transition resize-none", fieldErrors.descripcion ? "border-red-400 focus:ring-red-300" : "border-gray-200 focus:ring-pl-red/20 focus:border-pl-red/30")}
                />
                {fieldErrors.descripcion && <p className="text-xs text-red-600">{fieldErrors.descripcion}</p>}
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-gray-600 mb-1.5">
                  Precio (MXN) <span className="text-pl-red">*</span>
                </label>
                <input
                  value={precio}
                  onChange={(e) => { setPrecio(e.target.value); onClearFieldError?.("precio") }}
                  placeholder="0"
                  type="number"
                  min="0"
                  step="1"
                  className={cn("w-full bg-gray-50 border rounded-lg px-3 py-2.5 text-sm text-gray-700 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:bg-white transition", fieldErrors.precio ? "border-red-400 focus:ring-red-300" : "border-gray-200 focus:ring-pl-red/20 focus:border-pl-red/30")}
                />
                {fieldErrors.precio && <p className="text-xs text-red-600">{fieldErrors.precio}</p>}
              </div>

              {isEdit && (
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setActivo(!activo)}
                    className={cn(
                      "relative inline-flex h-5 w-9 items-center rounded-full transition-colors",
                      activo ? "bg-green-500" : "bg-gray-200"
                    )}
                  >
                    <span className={cn(
                      "inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform",
                      activo ? "translate-x-4" : "translate-x-0.5"
                    )} />
                  </button>
                  <span className="text-sm text-gray-600">{activo ? "Activo" : "Inactivo"}</span>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-gray-100 px-6 py-4">
              <Dialog.Close
                type="button"
                className="border border-gray-200 text-gray-600 px-4 py-2 rounded-lg text-sm hover:bg-gray-50 transition-colors"
              >
                Cancelar
              </Dialog.Close>
              <button
                type="submit"
                disabled={!isValid || isPending}
                className="flex items-center gap-2 bg-pl-red text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-pl-red-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isPending && <Loader2 size={14} className="animate-spin" />}
                {isEdit ? "Guardar cambios" : "Crear plan"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function Field({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <p className="text-xs text-gray-400 mb-0.5">{label}</p>
      <p className="text-sm text-gray-800">
        {value ?? <span className="text-gray-300">—</span>}
      </p>
    </div>
  )
}
