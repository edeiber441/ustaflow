import Link from "next/link"
import { cn } from "@/lib/utils"
import {
  Calendar,
  Users,
  Wallet,
  FileText,
  LayoutDashboard,
  ShieldCheck,
} from "lucide-react"
import { isAdmin } from "@/lib/auth/roles"
import { Logo } from "@/components/shared/logo"

const baseNavItems = [
  { href: "/", label: "Inicio", icon: LayoutDashboard },
  { href: "/clients", label: "Clientes", icon: Users },
  { href: "/calendar", label: "Calendario", icon: Calendar },
  { href: "/finances", label: "Finanzas", icon: Wallet },
  { href: "/invoices", label: "Facturas", icon: FileText },
]

const adminNavItem = { href: "/admin/usuarios", label: "Admin", icon: ShieldCheck }

export async function Sidebar() {
  const showAdmin = await isAdmin()
  const navItems = showAdmin ? [...baseNavItems, adminNavItem] : baseNavItems

  return (
    <aside className="hidden w-64 shrink-0 border-r bg-card md:block">
      <div className="flex h-16 items-center border-b px-6">
        <Link href="/" aria-label="UstaFlow — Inicio">
          <Logo size="md" />
        </Link>
      </div>
      <nav className="flex flex-col gap-1 p-3">
        {navItems.map((item) => {
          const Icon = item.icon
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              )}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </Link>
          )
        })}
      </nav>
    </aside>
  )
}
