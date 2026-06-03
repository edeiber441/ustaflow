import { createClient } from "@/lib/supabase/server"
import { getCurrentUser } from "@/lib/supabase/user"

export type Role = "admin" | "user"

export async function getRole(): Promise<Role> {
  const user = await getCurrentUser()
  if (!user) return "user"
  return user.app_metadata?.is_admin === true ? "admin" : "user"
}

export async function isAdmin(): Promise<boolean> {
  return (await getRole()) === "admin"
}

export async function requireAdmin(): Promise<void> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user || user.app_metadata?.is_admin !== true) {
    // Lanzamos un error para que lo capture el error boundary o el proxy
    throw new Error("Acceso restringido a administradores.")
  }
}
