"use client"

import { Menu } from "lucide-react"

import { Button } from "@/components/ui/button"
import { useMobileNav } from "./mobile-nav-provider"

/**
 * Botón hamburguesa que se muestra **solo en móvil** (<md) en el header.
 * Abre el drawer de navegación. La PC sigue usando el sidebar fijo.
 *
 * Lee el estado del drawer desde `MobileNavContext`. Debe estar dentro
 * de un <MobileNavProvider>.
 */
export function MobileMenuTrigger() {
  const { setOpen } = useMobileNav()
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="md:hidden"
      onClick={() => setOpen(true)}
      aria-label="Abrir menú de navegación"
    >
      <Menu className="h-5 w-5" />
    </Button>
  )
}

