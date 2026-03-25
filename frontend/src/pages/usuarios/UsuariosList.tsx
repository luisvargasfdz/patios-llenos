import { useState } from "react"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { UserPlus, Loader2, X, Check, Trash2, ShieldCheck } from "lucide-react"
import { cn } from "@/lib/utils"
import { usuariosApi } from "@/api/usuarios"
import type { Rol } from "@/types"

const ROLES: { value: Rol; label: string; desc: string }[] = [
  { value: "admin", label: "Administrador", desc: "Acceso completo al sistema" },
  { value: "capturista", label: "Capturista", desc: "Puede crear y editar clientes" },
  { value: "facturador", label: "Facturador", desc: "Solo visualización y facturas" },
]

const createSchema = z.object({
  nombre: z.string().min(2, "Mínimo 2 caracteres"),
  email: z.string().email("Email inválido"),
  password: z.string().min(8, "Mínimo 8 caracteres"),
  rol: z.enum(["admin", "capturista", "facturador"]),
})
type CreateForm = z.infer<typeof createSchema>

const inputCls = (hasError = false) =>
  cn(
    "w-full rounded-md border bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground",
    "focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent transition",
    hasError ? "border-destructive" : "border-input"
  )

const ROL_COLORS: Record<Rol, string> = {
  admin: "bg-secondary-600/20 text-secondary-600 dark:text-secondary-400",
  capturista: "bg-blue-500/20 text-blue-600 dark:text-blue-400",
  facturador: "bg-primary-400/20 text-primary-600 dark:text-primary-400",
}

export default function UsuariosList() {
  const qc = useQueryClient()
  const [showForm, setShowForm] = useState(false)

  const { data, isLoading } = useQuery({
    queryKey: ["usuarios"],
    queryFn: () => usuariosApi.listar({ size: 50 }),
  })

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateForm>({
    resolver: zodResolver(createSchema),
    defaultValues: { rol: "capturista" },
  })

  const crear = useMutation({
    mutationFn: (values: CreateForm) => usuariosApi.crear(values),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["usuarios"] })
      reset()
      setShowForm(false)
    },
  })

  const desactivar = useMutation({
    mutationFn: (id: string) => usuariosApi.desactivar(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["usuarios"] }),
  })

  const usuarios = data?.items ?? []

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Usuarios</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Gestión de accesos al sistema
          </p>
        </div>
        <button
          onClick={() => setShowForm(true)}
          className="flex items-center gap-2 rounded-md bg-secondary-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-secondary-700 transition-colors"
        >
          <UserPlus size={16} />
          Nuevo Usuario
        </button>
      </div>

      {/* Formulario de creación */}
      {showForm && (
        <div className="rounded-xl border border-primary-400/40 bg-primary-400/5 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-foreground">Nuevo usuario</h3>
            <button
              onClick={() => { setShowForm(false); reset() }}
              className="text-muted-foreground hover:text-foreground transition-colors"
            >
              <X size={18} />
            </button>
          </div>

          <form onSubmit={handleSubmit((v) => crear.mutate(v))} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-sm font-medium text-foreground">
                  Nombre <span className="text-destructive">*</span>
                </label>
                <input
                  {...register("nombre")}
                  placeholder="Nombre completo"
                  className={inputCls(!!errors.nombre)}
                />
                {errors.nombre && <p className="text-xs text-destructive">{errors.nombre.message}</p>}
              </div>

              <div className="space-y-1">
                <label className="text-sm font-medium text-foreground">
                  Email <span className="text-destructive">*</span>
                </label>
                <input
                  {...register("email")}
                  type="email"
                  placeholder="usuario@empresa.com"
                  className={inputCls(!!errors.email)}
                />
                {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
              </div>

              <div className="space-y-1">
                <label className="text-sm font-medium text-foreground">
                  Contraseña <span className="text-destructive">*</span>
                </label>
                <input
                  {...register("password")}
                  type="password"
                  placeholder="Mínimo 8 caracteres"
                  className={inputCls(!!errors.password)}
                />
                {errors.password && <p className="text-xs text-destructive">{errors.password.message}</p>}
              </div>

              <div className="space-y-1">
                <label className="text-sm font-medium text-foreground">
                  Rol <span className="text-destructive">*</span>
                </label>
                <select {...register("rol")} className={cn(inputCls(!!errors.rol), "cursor-pointer")}>
                  {ROLES.map((r) => (
                    <option key={r.value} value={r.value}>{r.label}</option>
                  ))}
                </select>
                {errors.rol && <p className="text-xs text-destructive">{errors.rol.message}</p>}
              </div>
            </div>

            {crear.error && (
              <p className="text-xs text-destructive">{(crear.error as Error).message}</p>
            )}

            <div className="flex justify-end gap-2">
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
                className="flex items-center gap-1.5 rounded-md bg-secondary-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-secondary-700 disabled:opacity-70 transition-colors"
              >
                {crear.isPending ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                Crear usuario
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Roles info */}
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

      {/* Tabla */}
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
                <th className="px-4 py-3 text-left font-medium text-muted-foreground">Usuario</th>
                <th className="px-4 py-3 text-left font-medium text-muted-foreground hidden md:table-cell">Email</th>
                <th className="px-4 py-3 text-left font-medium text-muted-foreground">Rol</th>
                <th className="px-4 py-3 text-left font-medium text-muted-foreground hidden sm:table-cell">Último acceso</th>
                <th className="w-10" />
              </tr>
            </thead>
            <tbody>
              {usuarios.map((u) => (
                <tr key={u.id} className="border-b border-border last:border-0 hover:bg-muted/30 transition-colors">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-primary-400 text-black text-xs font-bold">
                        {u.nombre.charAt(0).toUpperCase()}
                      </div>
                      <span className="font-medium text-foreground">{u.nombre}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">{u.email}</td>
                  <td className="px-4 py-3">
                    <span className={cn("inline-flex rounded-full px-2 py-0.5 text-xs font-medium capitalize", ROL_COLORS[u.rol])}>
                      {u.rol}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground hidden sm:table-cell text-xs">
                    {u.ultimo_acceso
                      ? new Date(u.ultimo_acceso).toLocaleDateString("es-MX")
                      : "Nunca"}
                  </td>
                  <td className="px-2">
                    <button
                      onClick={() => {
                        if (confirm(`¿Desactivar al usuario "${u.nombre}"?`)) {
                          desactivar.mutate(u.id)
                        }
                      }}
                      disabled={desactivar.isPending}
                      className="flex h-8 w-8 items-center justify-center rounded text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                      title="Desactivar usuario"
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
