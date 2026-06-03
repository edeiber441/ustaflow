"use client"

import { LogOut } from "lucide-react"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { signOutAction } from "@/app/(auth)/actions"

export function SignOutButton() {
  return (
    <form action={signOutAction}>
      <DropdownMenuItem asChild>
        <button
          type="submit"
          className="w-full"
        >
          <LogOut className="mr-2 h-4 w-4" />
          Cerrar sesión
        </button>
      </DropdownMenuItem>
    </form>
  )
}
