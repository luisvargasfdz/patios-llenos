import { useState, useRef, useEffect } from "react"
import { Menu, LogOut, KeyRound, ChevronDown, Check, X, Loader2, Eye, EyeOff } from "lucide-react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import * as Dialog from "@radix-ui/react-dialog"
import { useAuth } from "@/contexts/AuthContext"
import { useNavigate } from "react-router-dom"
import { usuariosApi } from "@/api/usuarios"
import { cn } from "@/lib/utils"

interface HeaderProps {
  onMenuToggle: () => void
}

const pwSchema = z
  .object({
    password_actual: z.string().min(1, "Requerido"),
    password_nuevo:  z.string().min(8, "Mínimo 8 caracteres"),
    confirmar:       z.string().min(1, "Requerido"),
  })
  .refine((d) => d.password_nuevo === d.confirmar, {
    message: "Las contraseñas no coinciden",
    path: ["confirmar"],
  })
type PwForm = z.infer<typeof pwSchema>

const inputCls = (hasError = false) =>
  cn(
    "w-full rounded-md border bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground",
    "focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent transition",
    hasError ? "border-destructive" : "border-input"
  )

export default function Header({ onMenuToggle }: HeaderProps) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const [dropOpen, setDropOpen]   = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [success, setSuccess]     = useState(false)
  const [apiError, setApiError]   = useState<string | null>(null)
  const [isPending, setIsPending] = useState(false)
  const [showActual, setShowActual] = useState(false)
  const [showNuevo, setShowNuevo]   = useState(false)
  const [showConf, setShowConf]     = useState(false)

  const dropRef = useRef<HTMLDivElement>(null)

  // Cierra el dropdown al hacer click fuera
  useEffect(() => {
    function handler(e: MouseEvent) {
      if (dropRef.current && !dropRef.current.contains(e.target as Node)) {
        setDropOpen(false)
      }
    }
    document.addEventListener("mousedown", handler)
    return () => document.removeEventListener("mousedown", handler)
  }, [])

  const form = useForm<PwForm>({ resolver: zodResolver(pwSchema) })

  function openModal() {
    setDropOpen(false)
    form.reset()
    setApiError(null)
    setSuccess(false)
    setModalOpen(true)
  }

  async function onSubmit(values: PwForm) {
    if (!user) return
    setIsPending(true)
    setApiError(null)
    try {
      await usuariosApi.cambiarPassword(user.id, {
        password_actual: values.password_actual,
        password_nuevo:  values.password_nuevo,
      })
      setSuccess(true)
      setTimeout(() => setModalOpen(false), 1800)
    } catch (e: unknown) {
      const msg =
        (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ??
        "Error al cambiar la contraseña"
      setApiError(msg)
    } finally {
      setIsPending(false)
    }
  }

  const handleLogout = async () => {
    await logout()
    navigate("/login")
  }

  const initials = user?.nombre
    ? user.nombre.split(" ").map((n) => n[0]).slice(0, 2).join("").toUpperCase()
    : "?"

  return (
    <header className="sticky top-0 z-10 flex h-14 items-center gap-4 border-b border-pl-gray-100 bg-white px-4 lg:px-6">
      <button
        onClick={onMenuToggle}
        className="lg:hidden text-pl-gray-400 hover:text-pl-gray-700 transition-colors"
      >
        <Menu size={20} />
      </button>

      <div className="flex-1" />

      <div className="flex items-center gap-2">
        {/* Avatar con dropdown */}
        <div className="relative" ref={dropRef}>
          <button
            onClick={() => setDropOpen((o) => !o)}
            className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-pl-gray-50 border border-pl-gray-100 hover:bg-pl-gray-100 transition-colors"
          >
            <div className="flex h-6 w-6 items-center justify-center rounded-md bg-pl-red text-white text-[10px] font-bold">
              {initials}
            </div>
            <span className="text-sm font-medium text-pl-gray-800">{user?.nombre}</span>
            <span className="text-[10px] font-semibold text-white bg-pl-red px-1.5 py-0.5 rounded capitalize">
              {user?.rol}
            </span>
            <ChevronDown size={12} className={cn("text-pl-gray-400 transition-transform", dropOpen && "rotate-180")} />
          </button>

          {dropOpen && (
            <div className="absolute right-0 top-full mt-1 w-48 rounded-lg border border-border bg-card shadow-lg z-50 overflow-hidden">
              <button
                onClick={openModal}
                className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm text-foreground hover:bg-muted transition-colors"
              >
                <KeyRound size={14} className="text-muted-foreground" />
                Cambiar contraseña
              </button>
              <div className="border-t border-border" />
              <button
                onClick={handleLogout}
                className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm text-destructive hover:bg-destructive/5 transition-colors"
              >
                <LogOut size={14} />
                Cerrar sesión
              </button>
            </div>
          )}
        </div>

        {/* Logout mobile */}
        <button
          onClick={handleLogout}
          className="flex sm:hidden h-8 w-8 items-center justify-center rounded-lg text-pl-gray-400 hover:bg-red-50 hover:text-pl-red transition-colors"
          title="Cerrar sesión"
        >
          <LogOut size={16} />
        </button>
      </div>

      {/* ── Modal cambiar contraseña ── */}
      <Dialog.Root open={modalOpen} onOpenChange={(o) => { if (!o) setModalOpen(false) }}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-full max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border bg-card shadow-xl data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95">

            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <Dialog.Title className="text-base font-semibold text-foreground flex items-center gap-2">
                <KeyRound size={16} className="text-secondary-600" />
                Cambiar contraseña
              </Dialog.Title>
              <Dialog.Close className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors">
                <X size={16} />
              </Dialog.Close>
            </div>

            {success ? (
              <div className="flex flex-col items-center gap-3 px-6 py-10">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-green-100">
                  <Check size={22} className="text-green-600" strokeWidth={2.5} />
                </div>
                <p className="text-sm font-medium text-foreground">Contraseña actualizada</p>
              </div>
            ) : (
              <form onSubmit={form.handleSubmit(onSubmit)} className="px-6 py-5 space-y-4">

                {/* Contraseña actual */}
                <div className="space-y-1">
                  <label className="text-sm font-medium text-foreground">
                    Contraseña actual <span className="text-destructive">*</span>
                  </label>
                  <div className="relative">
                    <input
                      {...form.register("password_actual")}
                      type={showActual ? "text" : "password"}
                      placeholder="Tu contraseña actual"
                      className={cn(inputCls(!!form.formState.errors.password_actual), "pr-9")}
                    />
                    <button type="button" onClick={() => setShowActual((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors">
                      {showActual ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                  {form.formState.errors.password_actual && (
                    <p className="text-xs text-destructive">{form.formState.errors.password_actual.message}</p>
                  )}
                </div>

                {/* Nueva contraseña */}
                <div className="space-y-1">
                  <label className="text-sm font-medium text-foreground">
                    Nueva contraseña <span className="text-destructive">*</span>
                  </label>
                  <div className="relative">
                    <input
                      {...form.register("password_nuevo")}
                      type={showNuevo ? "text" : "password"}
                      placeholder="Mínimo 8 caracteres"
                      className={cn(inputCls(!!form.formState.errors.password_nuevo), "pr-9")}
                    />
                    <button type="button" onClick={() => setShowNuevo((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors">
                      {showNuevo ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                  {form.formState.errors.password_nuevo && (
                    <p className="text-xs text-destructive">{form.formState.errors.password_nuevo.message}</p>
                  )}
                </div>

                {/* Confirmar */}
                <div className="space-y-1">
                  <label className="text-sm font-medium text-foreground">
                    Confirmar contraseña <span className="text-destructive">*</span>
                  </label>
                  <div className="relative">
                    <input
                      {...form.register("confirmar")}
                      type={showConf ? "text" : "password"}
                      placeholder="Repite la nueva contraseña"
                      className={cn(inputCls(!!form.formState.errors.confirmar), "pr-9")}
                    />
                    <button type="button" onClick={() => setShowConf((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors">
                      {showConf ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                  {form.formState.errors.confirmar && (
                    <p className="text-xs text-destructive">{form.formState.errors.confirmar.message}</p>
                  )}
                </div>

                {apiError && (
                  <p className="text-xs text-destructive">{apiError}</p>
                )}

                <div className="flex justify-end gap-2 pt-1">
                  <Dialog.Close asChild>
                    <button type="button" className="rounded-md px-4 py-2 text-sm text-muted-foreground hover:bg-muted transition-colors">
                      Cancelar
                    </button>
                  </Dialog.Close>
                  <button
                    type="submit"
                    disabled={isPending}
                    className="flex items-center gap-1.5 rounded-md bg-secondary-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-secondary-700 disabled:opacity-70 transition-colors"
                  >
                    {isPending
                      ? <><Loader2 size={14} className="animate-spin" /> Guardando...</>
                      : <><Check size={14} /> Guardar</>}
                  </button>
                </div>
              </form>
            )}

          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </header>
  )
}
