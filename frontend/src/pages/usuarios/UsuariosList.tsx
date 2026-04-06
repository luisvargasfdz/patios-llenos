import { useState, useEffect } from "react"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import * as Dialog from "@radix-ui/react-dialog"
import {
  UserPlus, Loader2, X, Check, Trash2, ShieldCheck, Edit, AlertTriangle, AlertCircle, KeyRound, Eye, EyeOff,
} from "lucide-react"
import { cn, parseApiErrors, getApiErrorMsg } from "@/lib/utils"
import { usuariosApi } from "@/api/usuarios"
import type { Rol, Usuario } from "@/types"

// ── Constantes ────────────────────────────────────────────────────────────────
const ROLES: { value: Rol; label: string; desc: string }[] = [
  { value: "admin",       label: "Administrador", desc: "Acceso completo al sistema" },
  { value: "capturista",  label: "Capturista",    desc: "Puede crear y editar clientes" },
  { value: "facturador",  label: "Facturador",    desc: "Solo visualización y facturas" },
]

const ROL_COLORS: Record<Rol, string> = {
  admin:       "bg-secondary-600/20 text-secondary-600 dark:text-secondary-400",
  capturista:  "bg-blue-500/20 text-blue-600 dark:text-blue-400",
  facturador:  "bg-primary-400/20 text-primary-600 dark:text-primary-400",
}

// ── Schemas ───────────────────────────────────────────────────────────────────
const createSchema = z.object({
  nombre:   z.string().min(2, "Mínimo 2 caracteres"),
  email:    z.string().email("Email inválido"),
  password: z.string().min(8, "Mínimo 8 caracteres"),
  rol:      z.enum(["admin", "capturista", "facturador"]),
})
type CreateForm = z.infer<typeof createSchema>

const editSchema = z.object({
  nombre: z.string().min(2, "Mínimo 2 caracteres"),
  rol:    z.enum(["admin", "capturista", "facturador"]),
  activo: z.boolean(),
})
type EditForm = z.infer<typeof editSchema>

const resetPwSchema = z
  .object({
    password_nuevo: z.string().min(8, "Mínimo 8 caracteres"),
    confirmar:      z.string().min(1, "Requerido"),
  })
  .refine((d) => d.password_nuevo === d.confirmar, {
    message: "Las contraseñas no coinciden",
    path: ["confirmar"],
  })
type ResetPwForm = z.infer<typeof resetPwSchema>

// ── Helpers ───────────────────────────────────────────────────────────────────
const inputCls = (hasError = false) =>
  cn(
    "w-full rounded-md border bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground",
    "focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent transition",
    hasError ? "border-destructive" : "border-input"
  )

// ── Toast ─────────────────────────────────────────────────────────────────────
function Toast({ message, onDone }: { message: string; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 3000)
    return () => clearTimeout(t)
  }, [onDone])

  return (
    <div className="fixed top-5 right-5 z-[100] flex items-center gap-2.5 rounded-xl border border-green-200 bg-white px-4 py-3 shadow-lg animate-in fade-in slide-in-from-top-2 duration-300">
      <div className="flex h-7 w-7 items-center justify-center rounded-full bg-green-100">
        <Check size={14} className="text-green-600" strokeWidth={2.5} />
      </div>
      <span className="text-sm font-medium text-gray-800">{message}</span>
      <button onClick={onDone} className="ml-1 text-gray-400 hover:text-gray-600 transition-colors">
        <X size={14} />
      </button>
    </div>
  )
}

// ── Componente principal ──────────────────────────────────────────────────────
export default function UsuariosList() {
  const qc = useQueryClient()

  // modales
  const [createOpen, setCreateOpen]     = useState(false)
  const [selectedUser, setSelectedUser] = useState<Usuario | null>(null)
  const [editOpen, setEditOpen]         = useState(false)
  const [deleteOpen, setDeleteOpen]     = useState(false)
  const [resetPwOpen, setResetPwOpen]   = useState(false)
  const [showNuevo, setShowNuevo]       = useState(false)
  const [showConf, setShowConf]         = useState(false)

  // toast
  const [toast, setToast] = useState<string | null>(null)
  const [errorPopup, setErrorPopup] = useState<string | null>(null)

  const { data, isLoading } = useQuery({
    queryKey: ["usuarios"],
    queryFn: () => usuariosApi.listar({ size: 50 }),
  })
  const usuarios = data?.items ?? []

  // ── Crear ──────────────────────────────────────────────────────────────────
  const createForm = useForm<CreateForm>({
    resolver: zodResolver(createSchema),
    defaultValues: { rol: "capturista" },
  })

  const crear = useMutation({
    mutationFn: (values: CreateForm) => usuariosApi.crear(values),
    onSuccess: (nuevoUsuario) => {
      // Agrega el usuario directamente al cache para actualización inmediata
      qc.setQueryData<{ items: Usuario[]; total: number }>(["usuarios"], (old) => {
        if (!old) return old
        return { ...old, items: [...old.items, nuevoUsuario], total: old.total + 1 }
      })
      // Luego sincroniza con el servidor en background
      qc.invalidateQueries({ queryKey: ["usuarios"] })
      createForm.reset()
      setCreateOpen(false)
      setToast("Usuario creado correctamente")
    },
    onError: (e: unknown) => {
      const errs = parseApiErrors(e)
      if (errs.email) createForm.setError("email", { message: errs.email })
      if (errs.nombre) createForm.setError("nombre", { message: errs.nombre })
      if (errs.password) createForm.setError("password", { message: errs.password })
      setErrorPopup(getApiErrorMsg(e))
    },
  })

  // ── Reset password (admin) ────────────────────────────────────────────────
  const resetPwForm = useForm<ResetPwForm>({ resolver: zodResolver(resetPwSchema) })

  const resetPassword = useMutation({
    mutationFn: ({ id, password_nuevo }: { id: string; password_nuevo: string }) =>
      usuariosApi.resetearPassword(id, { password_nuevo }),
    onSuccess: () => {
      setResetPwOpen(false)
      setSelectedUser(null)
      resetPwForm.reset()
      setToast("Contraseña reseteada correctamente")
    },
    onError: (e: unknown) => setErrorPopup(getApiErrorMsg(e)),
  })

  function openResetPw(u: Usuario) {
    resetPwForm.reset()
    setSelectedUser(u)
    setShowNuevo(false)
    setShowConf(false)
    setResetPwOpen(true)
  }

  // ── Editar ─────────────────────────────────────────────────────────────────
  const editForm = useForm<EditForm>({
    resolver: zodResolver(editSchema),
  })

  const actualizar = useMutation({
    mutationFn: ({ id, data }: { id: string; data: EditForm }) =>
      usuariosApi.actualizar(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["usuarios"] })
      setEditOpen(false)
      setSelectedUser(null)
      setToast("Usuario actualizado correctamente")
    },
    onError: (e: unknown) => {
      const errs = parseApiErrors(e)
      if (errs.nombre) editForm.setError("nombre", { message: errs.nombre })
      setErrorPopup(getApiErrorMsg(e))
    },
  })

  function openEdit(u: Usuario) {
    editForm.reset({ nombre: u.nombre, rol: u.rol, activo: u.activo })
    setSelectedUser(u)
    setEditOpen(true)
  }

  // ── Eliminar ───────────────────────────────────────────────────────────────
  const desactivar = useMutation({
    mutationFn: (id: string) => usuariosApi.desactivar(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["usuarios"] })
      setDeleteOpen(false)
      setSelectedUser(null)
      setToast("Usuario eliminado")
    },
  })

  return (
    <div className="space-y-5">

      {/* Toast éxito */}
      {toast && <Toast message={toast} onDone={() => setToast(null)} />}

      {/* Popup error */}
      {errorPopup && (
        <div
          className="fixed top-20 right-6 z-[9999] flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 px-5 py-3.5 shadow-lg backdrop-blur-sm max-w-sm cursor-pointer"
          onClick={() => setErrorPopup(null)}
        >
          <AlertCircle size={18} className="text-red-500 shrink-0 mt-0.5" />
          <span className="text-sm font-medium text-red-700 dark:text-red-400">{errorPopup}</span>
        </div>
      )}

      {/* ── Header ── */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Usuarios</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Gestión de accesos al sistema</p>
        </div>
        <button
          onClick={() => { createForm.reset({ rol: "capturista" }); setCreateOpen(true) }}
          className="flex items-center gap-2 rounded-md bg-secondary-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-secondary-700 transition-colors"
        >
          <UserPlus size={16} />
          Nuevo Usuario
        </button>
      </div>

      {/* ── Roles info ── */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {ROLES.map((r) => (
          <div key={r.value} className="rounded-lg border border-border bg-card p-3 flex items-center gap-3">
            <div className={cn("flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md", ROL_COLORS[r.value])}>
              <ShieldCheck size={15} />
            </div>
            <div>
              <p className="text-sm font-medium text-foreground">{r.label}</p>
              <p className="text-xs text-muted-foreground">{r.desc}</p>
            </div>
          </div>
        ))}
      </div>

      {/* ── Tabla ── */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        {isLoading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="animate-spin text-muted-foreground" size={24} />
          </div>
        ) : usuarios.length === 0 ? (
          <div className="py-12 text-center text-muted-foreground text-sm">
            No hay usuarios registrados.
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-border bg-muted/50">
              <tr>
                <th className="px-4 py-3 text-center font-medium text-muted-foreground">Usuario</th>
                <th className="px-4 py-3 text-center font-medium text-muted-foreground hidden md:table-cell">Email</th>
                <th className="px-4 py-3 text-center font-medium text-muted-foreground">Rol</th>
                <th className="px-4 py-3 text-center font-medium text-muted-foreground hidden sm:table-cell">Último acceso</th>
                <th className="px-4 py-3 text-center font-medium text-muted-foreground">Estado</th>
              </tr>
            </thead>
            <tbody>
              {usuarios.map((u) => (
                <tr
                  key={u.id}
                  onClick={() => setSelectedUser(u)}
                  className="border-b border-border last:border-0 hover:bg-muted/30 transition-colors cursor-pointer"
                >
                  <td className="px-4 py-3 text-center">
                    <span className="font-medium text-foreground">{u.nombre}</span>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground hidden md:table-cell text-center">{u.email}</td>
                  <td className="px-4 py-3 text-center">
                    <span className={cn("inline-flex rounded-full px-2 py-0.5 text-xs font-medium capitalize", ROL_COLORS[u.rol])}>
                      {u.rol}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground hidden sm:table-cell text-xs text-center">
                    {u.ultimo_acceso
                      ? new Date(u.ultimo_acceso).toLocaleDateString("es-MX")
                      : "Nunca"}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span className={cn(
                      "inline-flex rounded-full px-2 py-0.5 text-xs font-medium",
                      u.activo ? "bg-green-500/15 text-green-600" : "bg-muted text-muted-foreground"
                    )}>
                      {u.activo ? "Activo" : "Inactivo"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* ══════════════════════════════════════════════════════════════════════ */}
      {/* Modal: Crear usuario                                                  */}
      {/* ══════════════════════════════════════════════════════════════════════ */}
      <Dialog.Root open={createOpen} onOpenChange={(o) => { if (!o) { setCreateOpen(false); createForm.reset() } }}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-full max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border bg-card shadow-xl data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95">

            {/* Header */}
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <Dialog.Title className="text-base font-semibold text-foreground flex items-center gap-2">
                <UserPlus size={16} className="text-secondary-600" />
                Nuevo usuario
              </Dialog.Title>
              <Dialog.Close className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors">
                <X size={16} />
              </Dialog.Close>
            </div>

            {/* Form */}
            <form
              onSubmit={createForm.handleSubmit((v) => crear.mutate(v))}
              className="px-6 py-5 space-y-4"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-sm font-medium text-foreground">
                    Nombre <span className="text-destructive">*</span>
                  </label>
                  <input
                    {...createForm.register("nombre")}
                    placeholder="Nombre completo"
                    className={inputCls(!!createForm.formState.errors.nombre)}
                  />
                  {createForm.formState.errors.nombre && (
                    <p className="text-xs text-destructive">{createForm.formState.errors.nombre.message}</p>
                  )}
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <label className="text-sm font-medium text-foreground">
                    Email <span className="text-destructive">*</span>
                  </label>
                  <input
                    {...createForm.register("email")}
                    type="email"
                    placeholder="usuario@empresa.com"
                    className={inputCls(!!createForm.formState.errors.email)}
                  />
                  {createForm.formState.errors.email && (
                    <p className="text-xs text-destructive">{createForm.formState.errors.email.message}</p>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="text-sm font-medium text-foreground">
                    Contraseña <span className="text-destructive">*</span>
                  </label>
                  <input
                    {...createForm.register("password")}
                    type="password"
                    placeholder="Mínimo 8 caracteres"
                    className={inputCls(!!createForm.formState.errors.password)}
                  />
                  {createForm.formState.errors.password && (
                    <p className="text-xs text-destructive">{createForm.formState.errors.password.message}</p>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="text-sm font-medium text-foreground">
                    Rol <span className="text-destructive">*</span>
                  </label>
                  <select
                    {...createForm.register("rol")}
                    className={cn(inputCls(!!createForm.formState.errors.rol), "cursor-pointer")}
                  >
                    {ROLES.map((r) => (
                      <option key={r.value} value={r.value}>{r.label}</option>
                    ))}
                  </select>
                  {createForm.formState.errors.rol && (
                    <p className="text-xs text-destructive">{createForm.formState.errors.rol.message}</p>
                  )}
                </div>
              </div>

              {crear.error && (
                <p className="text-xs text-destructive">{(crear.error as Error).message}</p>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <Dialog.Close asChild>
                  <button
                    type="button"
                    className="rounded-md px-4 py-2 text-sm text-muted-foreground hover:bg-muted transition-colors"
                  >
                    Cancelar
                  </button>
                </Dialog.Close>
                <button
                  type="submit"
                  disabled={crear.isPending}
                  className="flex items-center gap-1.5 rounded-md bg-secondary-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-secondary-700 disabled:opacity-70 transition-colors"
                >
                  {crear.isPending
                    ? <><Loader2 size={14} className="animate-spin" /> Creando...</>
                    : <><Check size={14} /> Crear usuario</>}
                </button>
              </div>
            </form>

          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* ══════════════════════════════════════════════════════════════════════ */}
      {/* Modal: Detalle / acciones de usuario (click en fila)                  */}
      {/* ══════════════════════════════════════════════════════════════════════ */}
      <Dialog.Root
        open={!!selectedUser && !editOpen && !deleteOpen}
        onOpenChange={(o) => { if (!o) setSelectedUser(null) }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-full max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border bg-card shadow-xl data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95">

            {selectedUser && (
              <>
                {/* Header */}
                <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-4">
                  <div>
                    <Dialog.Title className="text-base font-semibold text-foreground">
                      {selectedUser.nombre}
                    </Dialog.Title>
                    <Dialog.Description className="text-xs text-muted-foreground mt-0.5">
                      {selectedUser.email}
                    </Dialog.Description>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={cn(
                      "inline-flex rounded-full px-2 py-0.5 text-xs font-medium",
                      selectedUser.activo ? "bg-green-500/15 text-green-600" : "bg-muted text-muted-foreground"
                    )}>
                      {selectedUser.activo ? "Activo" : "Inactivo"}
                    </span>
                    <Dialog.Close className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors">
                      <X size={16} />
                    </Dialog.Close>
                  </div>
                </div>

                {/* Info */}
                <div className="px-6 py-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">Rol</span>
                    <span className={cn("inline-flex rounded-full px-2 py-0.5 text-xs font-medium capitalize", ROL_COLORS[selectedUser.rol])}>
                      {ROLES.find((r) => r.value === selectedUser.rol)?.label ?? selectedUser.rol}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">Último acceso</span>
                    <span className="text-sm text-foreground">
                      {selectedUser.ultimo_acceso
                        ? new Date(selectedUser.ultimo_acceso).toLocaleDateString("es-MX")
                        : "Nunca"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">Registrado</span>
                    <span className="text-sm text-foreground">
                      {new Date(selectedUser.created_at).toLocaleDateString("es-MX")}
                    </span>
                  </div>
                </div>

                {/* Footer acciones */}
                <div className="flex justify-end gap-2 border-t border-border px-6 py-4">
                  <button
                    onClick={() => setDeleteOpen(true)}
                    className="flex items-center gap-2 border border-destructive/30 text-destructive px-4 py-2 rounded-lg text-sm font-medium hover:bg-destructive/5 transition-colors"
                  >
                    <Trash2 size={14} />
                    Eliminar
                  </button>
                  <button
                    onClick={() => openResetPw(selectedUser)}
                    className="flex items-center gap-2 border border-border text-foreground px-4 py-2 rounded-lg text-sm font-medium hover:bg-muted transition-colors"
                  >
                    <KeyRound size={14} />
                    Resetear clave
                  </button>
                  <button
                    onClick={() => openEdit(selectedUser)}
                    className="flex items-center gap-2 bg-secondary-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-secondary-700 transition-colors"
                  >
                    <Edit size={14} />
                    Editar
                  </button>
                </div>
              </>
            )}

          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* ══════════════════════════════════════════════════════════════════════ */}
      {/* Modal: Editar usuario                                                 */}
      {/* ══════════════════════════════════════════════════════════════════════ */}
      <Dialog.Root open={editOpen} onOpenChange={(o) => { if (!o) { setEditOpen(false); setSelectedUser(null) } }}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-full max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border bg-card shadow-xl data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95">

            {/* Header */}
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <Dialog.Title className="text-base font-semibold text-foreground flex items-center gap-2">
                <Edit size={16} className="text-secondary-600" />
                Editar usuario
              </Dialog.Title>
              <Dialog.Close className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors">
                <X size={16} />
              </Dialog.Close>
            </div>

            {/* Form */}
            <form
              onSubmit={editForm.handleSubmit((v) =>
                actualizar.mutate({ id: selectedUser!.id, data: v })
              )}
              className="px-6 py-5 space-y-4"
            >
              <div className="space-y-1">
                <label className="text-sm font-medium text-foreground">
                  Nombre <span className="text-destructive">*</span>
                </label>
                <input
                  {...editForm.register("nombre")}
                  placeholder="Nombre completo"
                  className={inputCls(!!editForm.formState.errors.nombre)}
                />
                {editForm.formState.errors.nombre && (
                  <p className="text-xs text-destructive">{editForm.formState.errors.nombre.message}</p>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-sm font-medium text-foreground">Rol</label>
                <select
                  {...editForm.register("rol")}
                  className={cn(inputCls(!!editForm.formState.errors.rol), "cursor-pointer")}
                >
                  {ROLES.map((r) => (
                    <option key={r.value} value={r.value}>{r.label}</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  id="activo-edit"
                  {...editForm.register("activo")}
                  className="h-4 w-4 rounded border-input accent-secondary-600 cursor-pointer"
                />
                <label htmlFor="activo-edit" className="text-sm font-medium text-foreground cursor-pointer">
                  Usuario activo
                </label>
              </div>

              {actualizar.error && (
                <p className="text-xs text-destructive">{(actualizar.error as Error).message}</p>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <Dialog.Close asChild>
                  <button
                    type="button"
                    className="rounded-md px-4 py-2 text-sm text-muted-foreground hover:bg-muted transition-colors"
                  >
                    Cancelar
                  </button>
                </Dialog.Close>
                <button
                  type="submit"
                  disabled={actualizar.isPending}
                  className="flex items-center gap-1.5 rounded-md bg-secondary-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-secondary-700 disabled:opacity-70 transition-colors"
                >
                  {actualizar.isPending
                    ? <><Loader2 size={14} className="animate-spin" /> Guardando...</>
                    : <><Check size={14} /> Guardar cambios</>}
                </button>
              </div>
            </form>

          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* ══════════════════════════════════════════════════════════════════════ */}
      {/* Modal: Confirmar eliminación                                          */}
      {/* ══════════════════════════════════════════════════════════════════════ */}
      <Dialog.Root open={deleteOpen} onOpenChange={(o) => { if (!o) { setDeleteOpen(false); setSelectedUser(null) } }}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-full max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border bg-card shadow-xl data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95">

            <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-4">
              <Dialog.Title className="text-base font-semibold text-foreground flex items-center gap-2">
                <AlertTriangle size={16} className="text-destructive" />
                Confirmar eliminación
              </Dialog.Title>
              <Dialog.Close className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors">
                <X size={16} />
              </Dialog.Close>
            </div>

            <div className="px-6 py-5">
              <Dialog.Description className="text-sm text-muted-foreground">
                ¿Seguro que deseas eliminar al usuario{" "}
                <span className="font-semibold text-foreground">{selectedUser?.nombre}</span>?
                Esta acción desactivará su acceso al sistema.
              </Dialog.Description>
            </div>

            <div className="flex justify-end gap-2 border-t border-border px-6 py-4">
              <Dialog.Close asChild>
                <button
                  type="button"
                  className="rounded-md px-4 py-2 text-sm text-muted-foreground hover:bg-muted transition-colors"
                >
                  Cancelar
                </button>
              </Dialog.Close>
              <button
                onClick={() => desactivar.mutate(selectedUser!.id)}
                disabled={desactivar.isPending}
                className="flex items-center gap-1.5 rounded-md bg-destructive px-4 py-2.5 text-sm font-semibold text-destructive-foreground hover:bg-destructive/90 disabled:opacity-70 transition-colors"
              >
                {desactivar.isPending
                  ? <><Loader2 size={14} className="animate-spin" /> Eliminando...</>
                  : <><Trash2 size={14} /> Eliminar</>}
              </button>
            </div>

          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* ══════════════════════════════════════════════════════════════════════ */}
      {/* Modal: Resetear contraseña (admin)                                    */}
      {/* ══════════════════════════════════════════════════════════════════════ */}
      <Dialog.Root open={resetPwOpen} onOpenChange={(o) => { if (!o) { setResetPwOpen(false); setSelectedUser(null) } }}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-full max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border bg-card shadow-xl data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95">

            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <Dialog.Title className="text-base font-semibold text-foreground flex items-center gap-2">
                <KeyRound size={16} className="text-secondary-600" />
                Resetear contraseña
              </Dialog.Title>
              <Dialog.Close className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors">
                <X size={16} />
              </Dialog.Close>
            </div>

            <form
              onSubmit={resetPwForm.handleSubmit((v) =>
                resetPassword.mutate({ id: selectedUser!.id, password_nuevo: v.password_nuevo })
              )}
              className="px-6 py-5 space-y-4"
            >
              {selectedUser && (
                <p className="text-sm text-muted-foreground">
                  Nueva contraseña para <span className="font-semibold text-foreground">{selectedUser.nombre}</span>
                </p>
              )}

              <div className="space-y-1">
                <label className="text-sm font-medium text-foreground">
                  Nueva contraseña <span className="text-destructive">*</span>
                </label>
                <div className="relative">
                  <input
                    {...resetPwForm.register("password_nuevo")}
                    type={showNuevo ? "text" : "password"}
                    placeholder="Mínimo 8 caracteres"
                    className={cn(inputCls(!!resetPwForm.formState.errors.password_nuevo), "pr-9")}
                  />
                  <button type="button" onClick={() => setShowNuevo((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors">
                    {showNuevo ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
                {resetPwForm.formState.errors.password_nuevo && (
                  <p className="text-xs text-destructive">{resetPwForm.formState.errors.password_nuevo.message}</p>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-sm font-medium text-foreground">
                  Confirmar contraseña <span className="text-destructive">*</span>
                </label>
                <div className="relative">
                  <input
                    {...resetPwForm.register("confirmar")}
                    type={showConf ? "text" : "password"}
                    placeholder="Repite la nueva contraseña"
                    className={cn(inputCls(!!resetPwForm.formState.errors.confirmar), "pr-9")}
                  />
                  <button type="button" onClick={() => setShowConf((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors">
                    {showConf ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
                {resetPwForm.formState.errors.confirmar && (
                  <p className="text-xs text-destructive">{resetPwForm.formState.errors.confirmar.message}</p>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <Dialog.Close asChild>
                  <button type="button" className="rounded-md px-4 py-2 text-sm text-muted-foreground hover:bg-muted transition-colors">
                    Cancelar
                  </button>
                </Dialog.Close>
                <button
                  type="submit"
                  disabled={resetPassword.isPending}
                  className="flex items-center gap-1.5 rounded-md bg-secondary-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-secondary-700 disabled:opacity-70 transition-colors"
                >
                  {resetPassword.isPending
                    ? <><Loader2 size={14} className="animate-spin" /> Guardando...</>
                    : <><Check size={14} /> Resetear</>}
                </button>
              </div>
            </form>

          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

    </div>
  )
}
