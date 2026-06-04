import Link from "next/link"
import { Building2, Users } from "lucide-react"

import { cn } from "@/lib/utils"
import { PageHeader } from "@/components/shared/page-header"

interface AdminLayoutProps {
  children: React.ReactNode
  title: string
  description: string
  activeTab: "usuarios" | "owners"
}

const TABS: Array<{
  id: "usuarios" | "owners"
  href: string
  label: string
  icon: React.ComponentType<{ className?: string }>
}> = [
  { id: "usuarios", href: "/admin/usuarios", label: "Usuarios", icon: Users },
  { id: "owners", href: "/admin/owners", label: "Negocios", icon: Building2 },
]

export function AdminLayout({
  children,
  title,
  description,
  activeTab,
}: AdminLayoutProps) {
  return (
    <div className="space-y-6">
      <PageHeader title={title} description={description} />
      <div className="border-b border-border">
        <nav className="flex gap-1" aria-label="Secciones de admin">
          {TABS.map((t) => {
            const Icon = t.icon
            const isActive = t.id === activeTab
            return (
              <Link
                key={t.id}
                href={t.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "inline-flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium transition-colors",
                  isActive
                    ? "border-brand-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="h-4 w-4" />
                {t.label}
              </Link>
            )
          })}
        </nav>
      </div>
      {children}
    </div>
  )
}
