import Link from "next/link"
import { Logo } from "@/components/shared/logo"

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="flex flex-col gap-6 p-6 sm:p-10 md:p-14">
        <Link href="/" aria-label="UstaFlow — Inicio">
          <Logo size="md" />
        </Link>
        <div className="flex flex-1 items-center justify-center">
          <div className="w-full max-w-sm">{children}</div>
        </div>
      </div>
      <div className="relative hidden bg-muted lg:block">
        <div className="absolute inset-0 bg-gradient-to-br from-foreground/95 via-foreground/85 to-foreground/70" />
        <div className="relative flex h-full flex-col justify-between p-10 text-background">
          <div className="space-y-4">
            <blockquote className="text-2xl font-medium leading-relaxed">
              &ldquo;Todo lo que necesito para gestionar mi negocio, en un solo
              lugar.&rdquo;
            </blockquote>
            <p className="text-sm text-background/70">
              Clientes, agenda, finanzas y facturas, simples como deben ser.
            </p>
          </div>
          <p className="text-xs text-background/60">
            &copy; {new Date().getFullYear()} UstaFlow
          </p>
        </div>
      </div>
    </div>
  )
}
