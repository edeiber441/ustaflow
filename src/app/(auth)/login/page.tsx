import Link from "next/link"
import { LoginForm } from "@/components/auth/login-form"
import { Sparkles } from "lucide-react"

interface LoginPageProps {
  searchParams: Promise<{ next?: string }>
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { next } = await searchParams

  return (
    <div className="w-full space-y-6">
      <div className="space-y-2">
        <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-foreground text-background lg:hidden">
          <Sparkles className="h-5 w-5" />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Bienvenido de vuelta
        </h1>
        <p className="text-sm text-muted-foreground">
          Ingresa con tu email y contraseña para acceder a tu panel.
        </p>
      </div>

      <LoginForm next={next} />

      <p className="text-center text-xs text-muted-foreground">
        ¿No tienes cuenta?{" "}
        <Link
          href="/register"
          className="underline-offset-4 hover:underline"
        >
          Solicitar acceso
        </Link>
      </p>
    </div>
  )
}
