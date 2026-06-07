"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { requirePermission, requirePermissionForWrite } from "@/lib/auth/roles"
import { citaSchema, normalizeCita } from "@/lib/validators/cita"
import type { Cita, Servicio, Trabajador } from "@/types/database"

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

/**
 * Mensaje legible cuando el trigger `citas_check_overlap` (P0001 "OVERLAP:")
 * bloquea la creación o edición de una cita. Devuelve `null` si no es
 * un error de superposición (deja pasar el mensaje original).
 */
function overlapErrorMessage(error: { code?: string; message?: string }): string | null {
  if (error.code === "P0001" && (error.message ?? "").startsWith("OVERLAP:")) {
    return "El colaborador ya tiene una cita en ese horario."
  }
  return null
}

/** Combina fecha (YYYY-MM-DD) + hora (HH:MM) en un Date, interpretando la
 *  hora en la zona del cliente (vía `tzOffsetMinutes` en el form, convención
 *  ISO: negativo al OESTE de UTC, p.ej. -300 para Colombia). Si el form no
 *  lo manda, cae a UTC (server en Vercel) — comportamiento legacy. */
function combineToDate(date: string, time: string, fd: FormData): Date {
  const raw = fd.get("tzOffsetMinutes")
  const total = raw == null ? 0 : Number(raw)
  const sign = total >= 0 ? "+" : "-"
  const abs = Math.abs(total)
  const hh = String(Math.floor(abs / 60)).padStart(2, "0")
  const mm = String(abs % 60).padStart(2, "0")
  return new Date(`${date}T${time}:00${sign}${hh}:${mm}`)
}

/** Trae las citas cuyo inicio esté dentro del rango [fromISO, toISO). */
export async function listCitasAction(
  fromISO: string,
  toISO: string,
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

/**
 * Lista de trabajadores activos para selects. RLS por tenant+permiso "workers".
 * Filtra los inactivos (no se deben asignar a nuevas citas).
 */
export async function listTrabajadoresForSelectAction(): Promise<
  { id: string; nombre: string }[]
> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("trabajadores")
    .select("id, nombre")
    .eq("activo", true)
    .order("nombre", { ascending: true })
  if (error) {
    console.error("listTrabajadoresForSelectAction", error)
    return []
  }
  return (data ?? []) as { id: string; nombre: string }[]
}

/**
 * Lista de servicios activos para selects (con duración para autocalcular fin).
 * RLS por tenant+permiso "services".
 */
export async function listServiciosForSelectAction(): Promise<Servicio[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("servicios")
    .select("*")
    .eq("activo", true)
    .order("nombre", { ascending: true })
  if (error) {
    console.error("listServiciosForSelectAction", error)
    return []
  }
  return (data ?? []) as Servicio[]
}

/** Para la grid: nombre + duracion_min (necesario para filtros/autofill). */
export async function listTrabajadoresFullAction(): Promise<Trabajador[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("trabajadores")
    .select("*")
    .order("nombre", { ascending: true })
  if (error) {
    console.error("listTrabajadoresFullAction", error)
    return []
  }
  return (data ?? []) as Trabajador[]
}

export async function createCitaAction(
  formData: FormData,
): Promise<ActionResult> {
  const session = await requirePermissionForWrite("calendar")
  const tenantId = session.tenantId
  if (!tenantId) {
    return { ok: false, message: "No se pudo determinar el tenant." }
  }

  const parsed = citaSchema.safeParse(formDataToObject(formData))
  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
  }

  const data = normalizeCita(parsed.data)
  const supabase = await createClient()
  const { error } = await supabase.from("citas").insert({
    tenant_id: tenantId,
    user_id: session.userId,
    cliente_id: data.clienteId,
    trabajador_id: data.trabajadorId,
    servicio_id: data.servicioId,
    fecha_hora_inicio: combineToDate(data.fecha, data.horaInicio, formData).toISOString(),
    fecha_hora_fin: combineToDate(data.fecha, data.horaFin, formData).toISOString(),
    estado: data.estado,
    titulo: data.titulo,
    notas: data.notas,
  })

  if (error) {
    const overlap = overlapErrorMessage(error as { code?: string; message?: string })
    if (overlap) return { ok: false, message: overlap }
    return { ok: false, message: error.message }
  }

  revalidatePath("/calendar")
  return { ok: true, message: "Cita creada." }
}

export async function updateCitaAction(
  id: string,
  formData: FormData,
): Promise<ActionResult> {
  const session = await requirePermissionForWrite("calendar")
  const tenantId = session.tenantId
  if (!tenantId) {
    return { ok: false, message: "No se pudo determinar el tenant." }
  }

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
      trabajador_id: data.trabajadorId,
      servicio_id: data.servicioId,
      fecha_hora_inicio: combineToDate(data.fecha, data.horaInicio, formData).toISOString(),
      fecha_hora_fin: combineToDate(data.fecha, data.horaFin, formData).toISOString(),
      estado: data.estado,
      titulo: data.titulo,
      notas: data.notas,
    })
    .eq("id", id)
    .eq("tenant_id", tenantId)

  if (error) {
    const overlap = overlapErrorMessage(error as { code?: string; message?: string })
    if (overlap) return { ok: false, message: overlap }
    return { ok: false, message: error.message }
  }

  revalidatePath("/calendar")
  return { ok: true, message: "Cita actualizada." }
}

export async function deleteCitaAction(id: string): Promise<ActionResult> {
  const session = await requirePermission("calendar")
  const tenantId = session.tenantId
  if (!tenantId) {
    return { ok: false, message: "No se pudo determinar el tenant." }
  }

  const supabase = await createClient()
  const { error } = await supabase
    .from("citas")
    .delete()
    .eq("id", id)
    .eq("tenant_id", tenantId)

  if (error) {
    if (error.code === "23503") {
      return {
        ok: false,
        message:
          "No se puede eliminar la cita porque está referenciada en otro registro.",
      }
    }
    return { ok: false, message: error.message }
  }

  revalidatePath("/calendar")
  return { ok: true, message: "Cita eliminada." }
}
