import Link from "next/link"
import { Calendar, Users, Wallet, FileText, ArrowRight } from "lucide-react"
import { getCurrentUser } from "@/lib/supabase/user"
import { getGreeting, greetingNameFromEmail } from "@/lib/greeting"

const modules = [
  {
    title: "Clientes",
    description: "Gestiona tu cartera de clientes y exporta datos.",
    href: "/clients",
    icon: Users,
  },
  {
    title: "Calendario",
    description: "Visualiza tus citas en una vista semanal.",
    href: "/calendar",
    icon: Calendar,
  },
  {
    title: "Finanzas",
    description: "Registra ingresos y gastos de tu negocio.",
    href: "/finances",
    icon: Wallet,
  },
  {
    title: "Facturas",
    description: "Genera facturas básicas en segundos.",
    href: "/invoices",
    icon: FileText,
  },
]

export default async function DashboardHomePage() {
  const user = await getCurrentUser()
  const name = greetingNameFromEmail(user?.email)
  const greeting = `${getGreeting()}${name ? `, ${name}` : ""}`

  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-semibold tracking-tight">{greeting}</h1>

      <div className="grid gap-4 sm:grid-cols-2">
        {modules.map((module) => {
          const Icon = module.icon
          return (
            <Link
              key={module.href}
              href={module.href}
              className="group focus-visible:outline-none"
            >
              <div className="flex h-full items-center gap-4 rounded-lg border bg-card p-5 transition-colors group-hover:border-foreground/30 group-focus-visible:border-foreground/40">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground transition-colors group-hover:bg-foreground group-hover:text-background">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="flex-1 space-y-0.5">
                  <p className="font-medium">{module.title}</p>
                  <p className="text-sm text-muted-foreground">
                    {module.description}
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
              </div>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
