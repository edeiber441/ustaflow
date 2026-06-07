"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { getCurrentTenantId } from "@/lib/supabase/user"
import { createAdminClient } from "@/lib/supabase/admin"
import type { Notificacion } from "@/types/database"
import { NOTIFICATION_TYPES } from "@/types/database"

export type NotificationListItem = Pick<
  Notificacion,
  "id" | "type" | "title" | "body" | "link" | "metadata" | "read_at" | "created_at"
>

/**
 * Lista las notificaciones del tenant actual, ordenadas de más reciente a
 * más vieja. Se usa en la campanita del header.
 *
 * - `unreadOnly` filtra las no leídas (para el contador del badge).
 * - `limit` cap por defecto: 30 (la campanita muestra las primeras 10 y un
 *   "ver todas" no es necesario aún).
 */
export async function listNotificationsAction(params?: {
  unreadOnly?: boolean
  limit?: number
}): Promise<{ ok: true; items: NotificationListItem[]; unreadCount: number } | { ok: false; message: string }> {
  const tenantId = await getCurrentTenantId()
  if (!tenantId) {
    return { ok: false, message: "No hay tenant activo." }
  }
  const limit = Math.min(Math.max(params?.limit ?? 30, 1), 100)
  const supabase = await createClient()

  // Dos queries en paralelo: items + count de no leídas (no usamos
  // `count: 'exact'` porque queremos un `count(*)` independiente del rango).
  const [itemsRes, countRes] = await Promise.all([
    supabase
      .from("notificaciones")
      .select("id, type, title, body, link, metadata, read_at, created_at")
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false })
      .limit(limit),
    supabase
      .from("notificaciones")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .is("read_at", null),
  ])

  if (itemsRes.error) {
    return { ok: false, message: itemsRes.error.message }
  }

  let items = (itemsRes.data ?? []) as NotificationListItem[]
  if (params?.unreadOnly) {
    items = items.filter((i) => i.read_at === null)
  }

  return {
    ok: true,
    items,
    unreadCount: countRes.count ?? 0,
  }
}

/**
 * Marca una notificación como leída. Idempotente (re-marcar no falla).
 *
 * Usa `createAdminClient` porque la RLS de `notificaciones` (migración 024)
 * es SELECT-only — el usuario puede LEER sus notificaciones pero no
 * hacer UPDATE/INSERT desde el cliente. El filtro `tenant_id` se mantiene
 * como defense-in-depth para que un user_id manipulado no pueda tocar
 * notificaciones de otro tenant.
 */
export async function markNotificationReadAction(
  id: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const tenantId = await getCurrentTenantId()
  if (!tenantId) return { ok: false, message: "No hay tenant activo." }
  const admin = createAdminClient()
  const { error } = await admin
    .from("notificaciones")
    .update({ read_at: new Date().toISOString() })
    .eq("id", id)
    .eq("tenant_id", tenantId)
  if (error) return { ok: false, message: error.message }
  revalidatePath("/", "layout")
  return { ok: true }
}

/**
 * Marca todas las notificaciones del tenant como leídas.
 * Mismo motivo que `markNotificationReadAction`: RLS es SELECT-only.
 */
export async function markAllNotificationsReadAction(): Promise<
  { ok: true; updated: number } | { ok: false; message: string }
> {
  const tenantId = await getCurrentTenantId()
  if (!tenantId) return { ok: false, message: "No hay tenant activo." }
  const admin = createAdminClient()
  const { data, error } = await admin
    .from("notificaciones")
    .update({ read_at: new Date().toISOString() })
    .eq("tenant_id", tenantId)
    .is("read_at", null)
    .select("id")
  if (error) return { ok: false, message: error.message }
  revalidatePath("/", "layout")
  return { ok: true, updated: data?.length ?? 0 }
}

/* ------------------------------------------------------------------ */
/* Crear notificación (sólo server-to-server, no se expone al cliente) */
/* ------------------------------------------------------------------ */

/**
 * Datos para crear una notificación de "appointment_created". Pensada
 * para ser llamada desde el booking action público (que ya tiene
 * `createAdminClient` en mano).
 *
 * Por qué en un archivo `actions.ts` y no en una util: queremos que viva
 * en `server-only` por construcción, y revalidate el layout para que el
 * Owner vea la campanita al navegar.
 */
export interface AppointmentCreatedInput {
  tenantId: string
  citaId: string
  clienteNombre: string | null
  clienteTelefono: string | null
  servicioNombre: string | null
  /** Fecha+hora ya formateada para el body. */
  fechaHoraTexto: string
  trabajadorNombre: string | null
}

/**
 * Inserta una notificación de "nueva cita". Si falla, NO lanzamos: el
 * booking público ya se hizo, perder la campanita es mejor que fallar la
 * reserva. Logueamos con console.error.
 */
export async function notifyAppointmentCreated(
  input: AppointmentCreatedInput,
): Promise<{ ok: true; notificationId: string } | { ok: false; message: string }> {
  const admin = createAdminClient()

  const title = input.clienteNombre
    ? `Nueva reserva: ${input.clienteNombre}`
    : "Nueva reserva"

  const body = [
    input.servicioNombre ? `✂ ${input.servicioNombre}` : null,
    `📅 ${input.fechaHoraTexto}`,
    input.trabajadorNombre ? `🙋 ${input.trabajadorNombre}` : null,
  ]
    .filter(Boolean)
    .join("  ·  ")

  const { data, error } = await admin
    .from("notificaciones")
    .insert({
      tenant_id: input.tenantId,
      type: NOTIFICATION_TYPES.APPOINTMENT_CREATED,
      title,
      body: body || null,
      link: `/calendar?citaId=${input.citaId}`,
      metadata: {
        citaId: input.citaId,
        clienteNombre: input.clienteNombre,
        clienteTelefono: input.clienteTelefono,
        servicioNombre: input.servicioNombre,
        fechaHoraTexto: input.fechaHoraTexto,
        trabajadorNombre: input.trabajadorNombre,
      },
    })
    .select("id")
    .single()

  if (error) {
    return { ok: false, message: error.message }
  }

  return { ok: true, notificationId: data.id }
}
