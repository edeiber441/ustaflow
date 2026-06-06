"use client"

import { ArrowLeft, Download, Printer } from "lucide-react"
import Link from "next/link"

import { Button } from "@/components/ui/button"

interface PrintActionsProps {
  /** Ruta a la que vuelve el botón "Volver". */
  backHref: string
  /** Número de la factura (mostrado en el título). */
  numero: string
}

/**
 * Acciones de la página de impresión:
 *  - "Volver"  → cierra la pestaña o navega al detalle.
 *  - "Descargar PDF"  → abre el diálogo de impresión con el documento
 *     prefijado en el nombre del archivo. El usuario elige "Guardar como PDF"
 *     como destino (Chrome, Edge, Firefox, Safari soportan esto).
 *  - "Imprimir"  → diálogo de impresión estándar.
 *
 * NOTA: este componente está pensado para usarse en una ruta TOP-LEVEL
 * (no dentro del dashboard) para que la impresión no incluya sidebar/header.
 */
export function PrintActions({ backHref, numero }: PrintActionsProps) {
  const handlePrint = () => {
    // Sugerimos un nombre de archivo limpio al imprimir/guardar.
    const original = document.title
    document.title = `Factura-${numero}`
    window.print()
    // Restauramos el título tras el diálogo de impresión.
    setTimeout(() => {
      document.title = original
    }, 500)
  }

  return (
    <div className="no-print sticky top-0 z-10 flex items-center justify-between gap-2 border-b bg-background/95 px-4 py-3 backdrop-blur">
      <Button asChild variant="ghost" size="sm">
        <Link href={backHref}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Volver
        </Link>
      </Button>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handlePrint}
        >
          <Download className="mr-2 h-4 w-4" />
          Descargar PDF
        </Button>
        <Button type="button" size="sm" onClick={handlePrint}>
          <Printer className="mr-2 h-4 w-4" />
          Imprimir
        </Button>
      </div>
    </div>
  )
}
