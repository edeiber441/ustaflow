"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { getCurrentUser } from "@/lib/supabase/user"
import { citaSchema, normalizeCita } from "@/lib/validators/cita"
import type { Cita } from "@/types/database"

export type ActionResult = {
  ok: boolean
  message?: string
  fieldErrors?: Record<string, string[]>
}

function formDataToObject(fd: FormData): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, value] of fd.entries()) {
    if (typeof value === "string") out[key] = value
  }
  return out
}

function fieldErrorsFromZod(error: unknown): Record<string, string[]> {
  if (error && typeof error === "object" && "flatten" in error) {
    return (error as { flatten: () => { fieldErrors: Record<string, string[]> } })
      .flatten()
      .fieldErrors
  }
  return {}
}

/** Combina fecha (YYYY-MM-DD) + hora (HH:MM) en un ISO string con la zona local del servidor. */
function combineToISO(date: string, time: string): string {
  // Construimos como si fuera local y dejamos que la BD (timestamptz) lo guarde en UTC
  return new Date(`${date}T${time}:00`).toISOString()
}

/** Trae las citas cuyo inicio esté dentro del rango [fromISO, toISO). */
export async function listCitasAction(
  fromISO: string,
  toISO: string
): Promise<Cita[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("citas")
    .select("*")
    .gte("fecha_hora_inicio", fromISO)
    .lt("fecha_hora_inicio", toISO)
    .order("fecha_hora_inicio", { ascending: true })
  if (error) {
    console.error("listCitasAction:", error)
    return []
  }
  return (data ?? []) as Cita[]
}

export async function listClientesForSelectAction(): Promise<
  { id: string; nombre: string }[]
> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("clientes")
    .select("id, nombre")
    .order("nombre", { ascending: true })
  if (error) {
    console.error("listClientesForSelectAction:", error)
    return []
  }
  return data ?? []
}

export async function createCitaAction(
  formData: FormData
): Promise<ActionResult> {
  const user = await getCurrentUser()
  if (!user) return { ok: false, message: "No autenticado." }

  const parsed = citaSchema.safeParse(formDataToObject(formData))
  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
  }

  const data = normalizeCita(parsed.data)
  const supabase = await createClient()
  const { error } = await supabase.from("citas").insert({
    user_id: user.id,
    cliente_id: data.clienteId,
    fecha_hora_inicio: combineToISO(data.fecha, data.horaInicio),
    fecha_hora_fin: combineToISO(data.fecha, data.horaFin),
    estado: data.estado,
  })

  if (error) {
    return { ok: false, message: error.message }
  }

  revalidatePath("/calendar")
  return { ok: true, message: "Cita creada." }
}

export async function updateCitaAction(
  id: string,
  formData: FormData
): Promise<ActionResult> {
  const user = await getCurrentUser()
  if (!user) return { ok: false, message: "No autenticado." }

  const parsed = citaSchema.safeParse(formDataToObject(formData))
  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
  }

  const data = normalizeCita(parsed.data)
  const supabase = await createClient()
  const { error } = await supabase
    .from("citas")
    .update({
      cliente_id: data.clienteId,
      fecha_hora_inicio: combineToISO(data.fecha, data.horaInicio),
      fecha_hora_fin: combineToISO(data.fecha, data.horaFin),
      estado: data.estado,
    })
    .eq("id", id)
    .eq("user_id", user.id)

  if (error) {
    return { ok: false, message: error.message }
  }

  revalidatePath("/calendar")
  return { ok: true, message: "Cita actualizada." }
}

export async function deleteCitaAction(id: string): Promise<ActionResult> {
  const user = await getCurrentUser()
  if (!user) return { ok: false, message: "No autenticado." }

  const supabase = await createClient()
  const { error } = await supabase
    .from("citas")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id)

  if (error) {
    return { ok: false, message: error.message }
  }

  revalidatePath("/calendar")
  return { ok: true, message: "Cita eliminada." }
}
