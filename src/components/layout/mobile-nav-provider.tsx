"use client"

import { createContext, useContext, useState, type ReactNode } from "react"
import { MobileSidebar, type MobileNavItem } from "./mobile-sidebar"
import { MobileMenuTrigger } from "./mobile-menu-trigger"

interface MobileNavContextValue {
  open: boolean
  setOpen: (open: boolean) => void
}

const MobileNavContext = createContext<MobileNavContextValue | null>(null)

export function useMobileNav(): MobileNavContextValue {
  const ctx = useContext(MobileNavContext)
  if (!ctx) {
    throw new Error("useMobileNav debe usarse dentro de <MobileNavProvider>")
  }
  return ctx
}

interface MobileNavProviderProps {
  items: MobileNavItem[]
  brandStyle: React.CSSProperties
  children: ReactNode
}

/**
 * Provider cliente que:
 *  - expone el trigger (botón hamburguesa) en cualquier parte del árbol
 *  - renderiza el drawer lateral al final del subtree
 *
 * Se usa desde el layout del dashboard, donde el trigger va en el header
 * y el drawer en el <body> (portal de Radix).
 *
 * FIX: el `brandStyle` se reinyecta en el root del `DialogContent` porque
 * el portal escapa del <div> del layout y pierde las CSS vars `--brand-*`.
 */
export function MobileNavProvider({ items, brandStyle, children }: MobileNavProviderProps) {
  const [open, setOpen] = useState(false)
  return (
    <MobileNavContext.Provider value={{ open, setOpen }}>
      {children}
      <MobileSidebar items={items} open={open} onOpenChange={setOpen} brandStyle={brandStyle} />
    </MobileNavContext.Provider>
  )
}

/** Re-export del trigger para que se consuma dentro del Provider. */
export { MobileMenuTrigger }
