import Link from "next/link"
import { SidebarNav, type SidebarNavItem } from "@/components/layout/sidebar-nav"
import { getVisibleNavItems, type NavItem } from "@/components/layout/nav-items"

export async function Sidebar() {
  const visible = await getVisibleNavItems()

  return (
    <aside className="hidden w-64 shrink-0 flex-col border-r border-border bg-sidebar md:flex">
      <div className="flex h-20 flex-col justify-center px-6">
        <Link href="/" aria-label="UstaFlow — Inicio" className="flex items-center gap-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-brand-primary text-brand-on-primary text-sm font-bold">
            UF
          </span>
          <span className="flex flex-col leading-tight">
            <span className="text-base font-bold tracking-tight text-foreground">UstaFlow</span>
            <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Centro de mando
            </span>
          </span>
        </Link>
      </div>
      <SidebarNav items={visible as SidebarNavItem[]} />
    </aside>
  )
}

export type { NavItem }
