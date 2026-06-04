import Link from "next/link"
import { Lock, Mail } from "lucide-react"
import { Button } from "@/components/ui/button"

export default function RegisterPage() {
  return (
    <div className="w-full space-y-8">
      <div className="space-y-3">
        <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-card">
          <Lock className="h-5 w-5 text-foreground" />
        </div>
        <h1 className="font-headline-lg text-3xl font-medium leading-tight tracking-tight text-foreground">
          Solicitar acceso
        </h1>
        <p className="font-body-lg text-muted-foreground">
          UstaFlow es una plataforma de pago. Para usar la app, primero debes
          adquirir una licencia y tu cuenta será creada por el administrador.
        </p>
      </div>

      <div className="rounded-lg border border-border bg-card p-5 text-sm">
        <p className="font-medium text-foreground">¿Ya tienes credenciales?</p>
        <p className="mt-1 text-muted-foreground">
          Inicia sesión con el email y contraseña que te proporcionó el
          administrador.
        </p>
        <Button asChild size="xl" className="mt-4 w-full">
          <Link href="/login">Ir a iniciar sesión</Link>
        </Button>
      </div>

      <div className="rounded-lg border border-border bg-muted/40 p-5 text-sm">
        <p className="font-medium text-foreground">¿Quieres una cuenta?</p>
        <p className="mt-1 text-muted-foreground">
          Contáctanos para contratar el servicio y te crearemos una cuenta.
        </p>
        <a
          href="mailto:purrinmateo999@gmail.com?subject=Quiero%20una%20cuenta%20en%20UstaFlow"
          className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted"
        >
          <Mail className="h-4 w-4" />
          Contactar al equipo
        </a>
      </div>
    </div>
  )
}
