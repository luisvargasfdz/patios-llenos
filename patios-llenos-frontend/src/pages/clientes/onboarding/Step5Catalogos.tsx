import { useState, useRef } from "react"
import { useMutation } from "@tanstack/react-query"
import { ChevronLeft, CheckCircle, Upload, FileSpreadsheet, Loader2, AlertCircle } from "lucide-react"
import { cn } from "@/lib/utils"
import { catalogosApi } from "@/api/catalogos"
import type { ImportResult } from "@/types"

interface Props {
  clienteId: string
  onFinish: () => void
  onPrev: () => void
}

function ImportCard({
  title,
  description,
  onImport,
  isPending,
  result,
  error,
}: {
  title: string
  description: string
  onImport: (file: File) => void
  isPending: boolean
  result?: ImportResult
  error?: string
}) {
  const inputRef = useRef<HTMLInputElement>(null)

  return (
    <div className="rounded-lg border border-border bg-muted/30 p-4 space-y-3">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-primary-400/20">
          <FileSpreadsheet size={20} className="text-primary-600 dark:text-primary-400" />
        </div>
        <div>
          <p className="font-medium text-foreground text-sm">{title}</p>
          <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
        </div>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) onImport(file)
          e.target.value = ""
        }}
      />

      {result ? (
        <div className="rounded-md bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 p-3 text-xs space-y-1">
          <div className="flex items-center gap-1.5 font-medium text-green-700 dark:text-green-400">
            <CheckCircle size={14} /> Importación completada
          </div>
          <p className="text-green-600 dark:text-green-500">
            {result.imported} nuevos · {result.updated} actualizados · {result.skipped} omitidos
          </p>
          {result.errors.length > 0 && (
            <p className="text-amber-600 dark:text-amber-400">
              {result.errors.length} fila(s) con errores
            </p>
          )}
        </div>
      ) : error ? (
        <div className="rounded-md bg-destructive/10 border border-destructive/20 p-3 text-xs text-destructive flex items-center gap-1.5">
          <AlertCircle size={14} /> {error}
        </div>
      ) : null}

      <button
        onClick={() => inputRef.current?.click()}
        disabled={isPending}
        className={cn(
          "flex items-center gap-2 rounded-md border border-dashed border-border px-4 py-2 text-sm text-muted-foreground hover:border-primary-400 hover:text-primary-600 transition-colors w-full justify-center",
          isPending && "opacity-60 cursor-not-allowed"
        )}
      >
        {isPending ? (
          <Loader2 size={14} className="animate-spin" />
        ) : (
          <Upload size={14} />
        )}
        {isPending ? "Importando..." : result ? "Reimportar" : "Seleccionar archivo (.xlsx / .csv)"}
      </button>
    </div>
  )
}

export default function Step5Catalogos({ clienteId, onFinish, onPrev }: Props) {
  const [llantasResult, setLlantasResult] = useState<ImportResult>()
  const [serviciosResult, setServiciosResult] = useState<ImportResult>()

  const importarLlantas = useMutation({
    mutationFn: (file: File) => catalogosApi.importarLlantas(clienteId, file),
    onSuccess: setLlantasResult,
  })

  const importarServicios = useMutation({
    mutationFn: (file: File) => catalogosApi.importarServicios(clienteId, file),
    onSuccess: setServiciosResult,
  })

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-foreground">Catálogos</h2>
        <p className="text-sm text-muted-foreground mt-0.5">
          Importa el catálogo de llantas y servicios desde Excel o CSV. Este paso es opcional.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <ImportCard
          title="Catálogo de Llantas"
          description="Marca, modelo, medida, precio de venta, existencia"
          onImport={(f) => importarLlantas.mutate(f)}
          isPending={importarLlantas.isPending}
          result={llantasResult}
          error={importarLlantas.error ? (importarLlantas.error as Error).message : undefined}
        />
        <ImportCard
          title="Catálogo de Servicios"
          description="Nombre, categoría, precio, tiempo estimado"
          onImport={(f) => importarServicios.mutate(f)}
          isPending={importarServicios.isPending}
          result={serviciosResult}
          error={importarServicios.error ? (importarServicios.error as Error).message : undefined}
        />
      </div>

      <div className="rounded-lg border border-border bg-muted/20 p-4">
        <p className="text-xs text-muted-foreground">
          <span className="font-medium text-foreground">Formato esperado:</span> El archivo debe tener encabezados
          reconocibles (marca, modelo, medida, precio_venta, existencia para llantas; nombre, precio, categoria para servicios).
          Los campos no reconocidos se omiten. Puedes importar después desde el detalle del cliente.
        </p>
      </div>

      {/* Resumen */}
      {(llantasResult || serviciosResult) && (
        <div className="rounded-lg border border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-900/20 p-4">
          <div className="flex items-center gap-2 text-green-700 dark:text-green-400 font-medium text-sm">
            <CheckCircle size={16} /> Catálogos cargados con éxito
          </div>
          <p className="text-xs text-green-600 dark:text-green-500 mt-1">
            Ya puedes finalizar el registro o agregar más información después.
          </p>
        </div>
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
          onClick={onFinish}
          className="flex items-center gap-2 rounded-md bg-primary-400 px-5 py-2.5 text-sm font-semibold text-black hover:bg-primary-500 transition-colors"
        >
          <CheckCircle size={16} />
          Finalizar registro
        </button>
      </div>
    </div>
  )
}
