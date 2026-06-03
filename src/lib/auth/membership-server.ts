// Funciones server-only — usan next/headers y el cliente server de Supabase.
import "server-only"
import { createClient } from "@/lib/supabase/server"
import type { Profile } from "@/types/database"

export async function getCurrentProfile(): Promise<Profile | null> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null
  const { data } = await supabase
    .from("profiles")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle()
  return (data ?? null) as Profile | null
}
