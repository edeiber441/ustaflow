"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  LayoutDashboard,
  Users,
  Sparkles,
  Package,
  UserCog,
  Calendar,
  Wallet,
  FileText,
  BadgePercent,
  Settings,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react"
import { cn } from "@/lib/utils"

const ICONS: Record<string, LucideIcon> = {
  "layout-dashboard": LayoutDashboard,
  users: Users,
  sparkles: Sparkles,
  package: Package,
  "user-cog": UserCog,
  calendar: Calendar,
  wallet: Wallet,
  "file-text": FileText,
  "badge-percent": BadgePercent,
  settings: Settings,
  "shield-check": ShieldCheck,
}

export type SidebarNavItem = {
  href: string
  label: string
  iconName: string
}

interface SidebarNavProps {
  items: SidebarNavItem[]
}

function isActive(currentPath: string, href: string): boolean {
  if (href === "/") return currentPath === "/"
  return currentPath === href || currentPath.startsWith(`${href}/`)
}

export function SidebarNav({ items }: SidebarNavProps) {
  const pathname = usePathname()
  return (
    <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-4 pb-4">
      {items.map((item) => {
        const Icon = ICONS[item.iconName] ?? LayoutDashboard
        const active = isActive(pathname, item.href)
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-md px-3 py-2.5 text-sm transition-colors",
              active
                ? "bg-brand-primary-container text-brand-on-primary-container"
                : "text-muted-foreground hover:bg-surface-container hover:text-foreground"
            )}
          >
            <Icon className="h-4 w-4" />
            <span className="font-label-md">{item.label}</span>
          </Link>
        )
      })}
    </nav>
  )
}
