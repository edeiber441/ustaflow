import Link from "next/link"
import { Lock, Mail } from "lucide-react"
import { Button } from "@/components/ui/button"

export default function RegisterPage() {
  return (
    <div className="w-full space-y-6">
      <div className="space-y-2">
        <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-foreground text-background">
          <Lock className="h-5 w-5" />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Acceso por invitación
        </h1>
        <p className="text-sm text-muted-foreground">
          UstaFlow es una plataforma de pago. Para usar la app, primero debes
          adquirir una licencia y tu cuenta será creada por el administrador.
        </p>
      </div>

      <div className="rounded-md border bg-card p-4 text-sm">
        <p className="font-medium">¿Ya tienes credenciales?</p>
        <p className="mt-1 text-muted-foreground">
          Inicia sesión con el email y contraseña que te proporcionó el
          administrador.
        </p>
        <Button asChild className="mt-3 w-full">
          <Link href="/login">Ir a iniciar sesión</Link>
        </Button>
      </div>

      <div className="rounded-md border bg-muted/30 p-4 text-sm">
        <p className="font-medium">¿Quieres una cuenta?</p>
        <p className="mt-1 text-muted-foreground">
          Contáctanos para contratar el servicio y te crearemos una cuenta.
        </p>
        <a
          href="mailto:ventas@ustaflow.com?subject=Quiero%20una%20cuenta%20en%20UstaFlow"
          className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-md border bg-background px-3 py-2 text-sm font-medium transition-colors hover:bg-muted"
        >
          <Mail className="h-4 w-4" />
          Contactar al equipo
        </a>
      </div>
    </div>
  )
}
