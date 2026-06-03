"use server"

import { revalidatePath } from "next/cache"
import { createAdminClient } from "@/lib/supabase/admin"
import { publicBookingSchema } from "@/lib/validators/booking"

export type PublicBookingResult = {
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
 * Server action PÚBLICO (sin auth).
 * 1. Valida el token contra la tabla profiles
 * 2. Busca o crea un cliente para ese negocio
 * 3. Crea una cita con estado "agendada"
 *
 * Usa el cliente con service_role para saltar RLS (necesario para que un
 * visitante sin login pueda crear registros a nombre del negocio).
 */
export async function publicBookingAction(
  token: string,
  formData: FormData
): Promise<PublicBookingResult> {
  const parsed = publicBookingSchema.safeParse(formDataToObject(formData))
  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
  }

  // Validación de UUID para evitar inyecciones en la URL
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token)
  ) {
    return { ok: false, message: "Link inválido." }
  }

  const admin = createAdminClient()

  // 1) Buscar el negocio por token
  const { data: profile, error: pErr } = await admin
    .from("profiles")
    .select("user_id, business_name, is_active, membership_end_date")
    .eq("public_booking_token", token)
    .maybeSingle()

  if (pErr || !profile) {
    return { ok: false, message: "Link inválido o expirado." }
  }

  // Validación de membresía / suspensión
  if (!profile.is_active) {
    return { ok: false, message: "Este negocio no está aceptando reservas." }
  }
  if (
    profile.membership_end_date &&
    new Date(profile.membership_end_date) < new Date(new Date().toDateString())
  ) {
    return {
      ok: false,
      message: "El servicio de reservas no está disponible temporalmente.",
    }
  }

  // 2) Buscar cliente existente por email para ese negocio
  const { data: existingCliente } = await admin
    .from("clientes")
    .select("id")
    .eq("user_id", profile.user_id)
    .eq("email", parsed.data.email)
    .maybeSingle()

  let clienteId: string
  if (existingCliente) {
    clienteId = existingCliente.id
  } else {
    // Crear cliente nuevo
    const { data: newCliente, error: cErr } = await admin
      .from("clientes")
      .insert({
        user_id: profile.user_id,
        nombre: parsed.data.nombre,
        email: parsed.data.email,
        telefono: parsed.data.telefono || null,
        notas: parsed.data.notas || null,
      })
      .select("id")
      .single()
    if (cErr || !newCliente) {
      return {
        ok: false,
        message: cErr?.message ?? "No se pudo registrar al cliente.",
      }
    }
    clienteId = newCliente.id
  }

  // 3) Crear la cita
  const fechaHoraInicio = new Date(`${parsed.data.fecha}T${parsed.data.horaInicio}:00`)
  const fechaHoraFin = new Date(`${parsed.data.fecha}T${parsed.data.horaFin}:00`)

  const { error: citaErr } = await admin.from("citas").insert({
    user_id: profile.user_id,
    cliente_id: clienteId,
    fecha_hora_inicio: fechaHoraInicio.toISOString(),
    fecha_hora_fin: fechaHoraFin.toISOString(),
    estado: "agendada",
  })

  if (citaErr) {
    return { ok: false, message: citaErr.message }
  }

  // Re-cache del calendario (no es estrictamente necesario porque la action
  // se llama desde una ruta pública, pero no hace daño)
  try {
    revalidatePath("/calendar")
  } catch {
    // noop
  }

  return {
    ok: true,
    message: "Tu cita ha sido agendada. Te contactaremos pronto para confirmar.",
  }
}
