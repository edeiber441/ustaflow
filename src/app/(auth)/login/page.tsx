import Link from "next/link"
import { LoginForm } from "@/components/auth/login-form"
import { Sparkles } from "lucide-react"

interface LoginPageProps {
  searchParams: Promise<{ next?: string }>
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { next } = await searchParams

  return (
    <div className="w-full space-y-8">
      <div className="space-y-3">
        <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-card lg:hidden">
          <Sparkles className="h-5 w-5 text-foreground" />
        </div>
        <h1 className="font-headline-lg text-3xl font-medium leading-tight tracking-tight text-foreground">
          Bienvenido de vuelta
        </h1>
        <p className="font-body-lg text-muted-foreground">
          Ingresa con tu email y contraseña para acceder a tu panel.
        </p>
      </div>

      <LoginForm next={next} />

      <div className="space-y-2 pt-2">
        <p className="text-center text-sm text-muted-foreground">
          ¿No tienes cuenta?{" "}
          <Link
            href="/register"
            className="font-medium text-foreground underline-offset-4 hover:underline"
          >
            Solicitar acceso
          </Link>
        </p>

        <p className="text-center text-xs text-muted-foreground">
          ¿Problemas para entrar? Escríbenos a{" "}
          <a
            href="mailto:purrinmateo999@gmail.com"
            className="font-medium text-foreground underline-offset-4 hover:underline"
          >
            purrinmateo999@gmail.com
          </a>
        </p>
      </div>
    </div>
  )
}
