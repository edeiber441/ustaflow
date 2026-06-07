"use client"

import { useEffect } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  BadgePercent,
  Calendar,
  FileText,
  LayoutDashboard,
  Package,
  Settings as SettingsIcon,
  Sparkles,
  UserCog,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react"

import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

const ICONS: Record<string, LucideIcon> = {
  "layout-dashboard": LayoutDashboard,
  users: Users,
  "user-cog": UserCog,
  calendar: Calendar,
  package: Package,
  sparkles: Sparkles,
  "file-text": FileText,
  wallet: Wallet,
  "badge-percent": BadgePercent,
  settings: SettingsIcon,
}

export type MobileNavItem = {
  href: string
  label: string
  iconName: string
}

interface MobileSidebarProps {
  items: MobileNavItem[]
  open: boolean
  onOpenChange: (open: boolean) => void
  brandStyle: React.CSSProperties
}

function isActive(currentPath: string, href: string): boolean {
  if (href === "/") return currentPath === "/"
  return currentPath === href || currentPath.startsWith(`${href}/`)
}

export function MobileSidebar({ items, open, onOpenChange, brandStyle }: MobileSidebarProps) {
  const pathname = usePathname()

  // Cierra automáticamente al cambiar de ruta
  useEffect(() => {
    if (open) onOpenChange(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton
        style={brandStyle}
        className="inset-y-0 left-0 right-auto w-[88vw] max-w-sm translate-x-0 translate-y-0 rounded-none rounded-r-lg p-0 sm:max-w-sm data-[state=open]:slide-in-from-left data-[state=closed]:slide-out-to-left"
      >
        <div className="flex h-full flex-col">
          <div className="flex h-16 items-center border-b border-border px-5">
            <Link
              href="/"
              aria-label="UstaFlow — Inicio"
              className="flex items-center gap-3"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-md bg-brand-primary text-brand-on-primary text-sm font-bold">
                UF
              </span>
              <span className="flex flex-col leading-tight">
                <span className="text-base font-bold tracking-tight text-foreground">
                  UstaFlow
                </span>
                <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Menú
                </span>
              </span>
            </Link>
          </div>

          <nav
            className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 pb-6 pt-3"
            aria-label="Navegación principal"
          >
            <DialogTitle className="sr-only">Navegación principal</DialogTitle>
            {items.map((item) => {
              const Icon = ICONS[item.iconName] ?? LayoutDashboard
              const active = isActive(pathname, item.href)
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 rounded-md px-3 py-3 text-sm transition-colors",
                    active
                      ? "bg-brand-primary-container text-brand-on-primary-container"
                      : "text-muted-foreground hover:bg-surface-container hover:text-foreground"
                  )}
                >
                  <Icon className="h-5 w-5" />
                  <span className="font-label-md">{item.label}</span>
                </Link>
              )
            })}
          </nav>
        </div>
      </DialogContent>
    </Dialog>
  )
}
