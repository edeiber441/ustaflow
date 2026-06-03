import Link from "next/link"
import { notFound } from "next/navigation"
import { format, parseISO } from "date-fns"
import { es } from "date-fns/locale"
import { ArrowLeft } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { PrintButton } from "@/components/invoices/print-button"
import { getFacturaConLineasAction } from "../../actions"
import { getCurrentProfile } from "@/lib/auth/membership-server"
import { formatCOP, formatCOPDecimal } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { EstadoFactura } from "@/types/database"

interface PageProps {
  params: Promise<{ id: string }>
}

const ESTADO_LABEL: Record<EstadoFactura, string> = {
  borrador: "Borrador",
  emitida: "Emitida",
  pagada: "Pagada",
  vencida: "Vencida",
  anulada: "Anulada",
}

const ESTADO_CLASS: Record<EstadoFactura, string> = {
  borrador: "border-muted-foreground/30 bg-muted text-muted-foreground",
  emitida: "border-foreground/30 bg-foreground/10 text-foreground",
  pagada: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  vencida: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  anulada: "border-muted-foreground/30 bg-muted text-muted-foreground line-through",
}

function formatDate(iso: string): string {
  return format(parseISO(iso), "dd 'de' MMMM 'de' yyyy", { locale: es })
}

export default async function PrintInvoicePage({ params }: PageProps) {
  const { id } = await params
  const [factura, profile] = await Promise.all([
    getFacturaConLineasAction(id),
    getCurrentProfile(),
  ])
  if (!factura) notFound()

  return (
    <div className="min-h-screen bg-muted/30 print:bg-white">
      {/* Toolbar (oculto al imprimir) */}
      <div className="no-print sticky top-0 z-10 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 py-3">
          <Button asChild variant="ghost" size="sm">
            <Link href={`/invoices/${factura.id}`}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Volver a la factura
            </Link>
          </Button>
          <PrintButton />
        </div>
      </div>

      {/* Hoja de la factura */}
      <article className="mx-auto my-6 max-w-3xl bg-card p-8 shadow-sm print:my-0 print:shadow-none print:border-0 print:bg-white">
        <header className="flex flex-col gap-4 border-b pb-6 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs uppercase tracking-wider text-muted-foreground">
              Factura
            </p>
            <h1 className="font-mono text-2xl font-semibold tracking-tight">
              {factura.numero}
            </h1>
            <p className="mt-1 text-xs text-muted-foreground">
              {profile?.business_name || "Tu Negocio"}
            </p>
          </div>
          <div className="text-right">
            <Badge
              variant="outline"
              className={cn("border text-sm", ESTADO_CLASS[factura.estado])}
            >
              {ESTADO_LABEL[factura.estado]}
            </Badge>
            <p className="mt-2 text-xs text-muted-foreground">
              Emisión: {formatDate(factura.fecha_emision)}
            </p>
            {factura.fecha_vencimiento ? (
              <p className="text-xs text-muted-foreground">
                Vencimiento: {formatDate(factura.fecha_vencimiento)}
              </p>
            ) : null}
          </div>
        </header>

        <section className="mt-6 grid gap-6 sm:grid-cols-2">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              De
            </p>
            <p className="mt-1 font-medium">{profile?.business_name || "Tu Negocio"}</p>
            <p className="text-sm text-muted-foreground">
              Nit / Identificación: pendiente
            </p>
          </div>
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Para
            </p>
            {factura.cliente_id ? (
              <ClienteBlock clienteId={factura.cliente_id} />
            ) : (
              <p className="mt-1 text-sm italic text-muted-foreground">
                Sin cliente asignado
              </p>
            )}
          </div>
        </section>

        <section className="mt-8">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12">#</TableHead>
                <TableHead>Descripción</TableHead>
                <TableHead className="w-20 text-right">Cant.</TableHead>
                <TableHead className="w-32 text-right">Precio unit.</TableHead>
                <TableHead className="w-32 text-right">Subtotal</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {factura.lineas.map((l, i) => (
                <TableRow key={l.id}>
                  <TableCell className="text-muted-foreground">
                    {i + 1}
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    {l.descripcion}
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums">
                    {Number(l.cantidad)}
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums">
                    {formatCOPDecimal(Number(l.precio_unitario))}
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums">
                    {formatCOPDecimal(Number(l.subtotal))}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>

        <section className="mt-6 flex justify-end">
          <dl className="w-full max-w-xs space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-muted-foreground">Subtotal</dt>
              <dd className="font-mono tabular-nums">
                {formatCOP(Number(factura.subtotal))}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-muted-foreground">
                Impuesto ({Number(factura.tasa_impuesto)}%)
              </dt>
              <dd className="font-mono tabular-nums">
                {formatCOP(Number(factura.impuestos))}
              </dd>
            </div>
            <div className="flex items-center justify-between border-t pt-2 text-base font-semibold">
              <dt>Total</dt>
              <dd className="font-mono tabular-nums">
                {formatCOP(Number(factura.total))}
              </dd>
            </div>
          </dl>
        </section>

        {factura.notas ? (
          <section className="mt-8 border-t pt-6">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Notas
            </p>
            <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">
              {factura.notas}
            </p>
          </section>
        ) : null}

        <footer className="mt-12 border-t pt-4 text-center text-xs text-muted-foreground">
          Gracias por tu preferencia.
        </footer>
      </article>

      {/* Estilos específicos para impresión */}
      <style
        dangerouslySetInnerHTML={{
          __html: `
            @media print {
              body { background: #fff !important; }
              .no-print { display: none !important; }
              @page { margin: 1.2cm; size: A4; }
            }
          `,
        }}
      />
    </div>
  )
}

/** Sub-componente que obtiene el nombre del cliente (server-side). */
async function ClienteBlock({ clienteId }: { clienteId: string }) {
  const { createClient } = await import("@/lib/supabase/server")
  const supabase = await createClient()
  const { data } = await supabase
    .from("clientes")
    .select("nombre, email, telefono")
    .eq("id", clienteId)
    .maybeSingle()
  if (!data) {
    return (
      <p className="mt-1 text-sm italic text-muted-foreground">
        Cliente no encontrado
      </p>
    )
  }
  return (
    <>
      <p className="mt-1 font-medium">{data.nombre}</p>
      {data.email ? (
        <p className="text-sm text-muted-foreground">{data.email}</p>
      ) : null}
      {data.telefono ? (
        <p className="text-sm text-muted-foreground">{data.telefono}</p>
      ) : null}
    </>
  )
}
