import Link from "next/link"
import { Logo } from "@/components/shared/logo"

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="flex flex-col gap-10 p-6 sm:p-10 md:p-14">
        <Link href="/" aria-label="UstaFlow — Inicio">
          <Logo size="md" />
        </Link>
        <div className="flex flex-1 items-center justify-center">
          <div className="w-full max-w-sm">{children}</div>
        </div>
        <p className="text-xs text-muted-foreground">
          &copy; {new Date().getFullYear()} UstaFlow
        </p>
      </div>
      <div className="relative hidden border-l border-border bg-card lg:block">
        <div className="flex h-full flex-col justify-between p-10 md:p-14">
          <div className="space-y-6">
            <blockquote className="font-headline-lg text-foreground text-3xl font-medium leading-tight">
              &ldquo;Todo lo que necesito para gestionar mi negocio, en un solo
              lugar.&rdquo;
            </blockquote>
            <p className="font-body-lg max-w-md text-muted-foreground">
              Clientes, agenda, finanzas y facturas, simples como deben ser.
            </p>
          </div>
          <div className="flex items-center gap-3 text-label-sm text-muted-foreground">
            <span className="inline-flex h-1.5 w-1.5 rounded-full bg-foreground" />
            <span>Diseñado para equipos de servicio</span>
          </div>
        </div>
      </div>
    </div>
  )
}
