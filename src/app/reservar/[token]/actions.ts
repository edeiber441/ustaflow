"use server"

import { headers } from "next/headers"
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

function overlapErrorMessage(error: { code?: string; message?: string }): string | null {
  if (error.code === "P0001" && (error.message ?? "").startsWith("OVERLAP:")) {
    return "El colaborador ya tiene una cita en ese horario. Elige otro horario o colaborador."
  }
  return null
}

function addMinutesToHHMM(hhmm: string, minutes: number): string | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm)
  if (!m) return null
  const total = parseInt(m[1], 10) * 60 + parseInt(m[2], 10) + minutes
  const wrapped = ((total % 1440) + 1440) % 1440
  return `${Math.floor(wrapped / 60)
    .toString()
    .padStart(2, "0")}:${(wrapped % 60).toString().padStart(2, "0")}`
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Extrae la IP del visitante. Soporta proxies (x-forwarded-for). */
async function getClientIp(): Promise<string> {
  const h = await headers()
  const xff = h.get("x-forwarded-for")
  if (xff) return xff.split(",")[0].trim()
  return (
    h.get("x-real-ip") ??
    h.get("cf-connecting-ip") ??
    "0.0.0.0"
  )
}

/**
 * Server action PÚBLICO (sin auth).
 *  0. Rate-limit por (token, IP) y validación de fecha futura.
 *  1. Valida el token contra `tenants.public_booking_token` (security definer)
 *  2. Verifica que el servicio y el colaborador existan y pertenezcan al tenant
 *  3. Busca o crea un cliente para ese tenant
 *  4. Crea la cita con `tenant_id`, `servicio_id`, `trabajador_id`
 *
 * Usa el cliente con service_role para saltar RLS (necesario para que un
 * visitante sin login pueda crear registros a nombre del negocio).
 */
export async function publicBookingAction(
  token: string,
  formData: FormData,
): Promise<PublicBookingResult> {
  const parsed = publicBookingSchema.safeParse(formDataToObject(formData))
  if (!parsed.success) {
    return { ok: false, fieldErrors: fieldErrorsFromZod(parsed.error) }
  }

  if (!UUID_RE.test(token)) {
    return { ok: false, message: "Link inválido." }
  }

  // 0) Validación de fecha futura (la fecha del form ya es YYYY-MM-DD local).
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const requestedDate = new Date(`${parsed.data.fecha}T00:00:00`)
  if (requestedDate < today) {
    return { ok: false, message: "La fecha debe ser hoy o posterior." }
  }

  const admin = createAdminClient()

  // 0.b) Rate-limit: máximo 5 intentos cada 10 minutos por (token, IP).
  const ip = await getClientIp()
  const { data: blocked } = await admin.rpc("booking_attempts_exceeded", {
    p_token: token,
    p_ip: ip,
    p_window_min: 10,
    p_max: 5,
  })
  if (blocked === true) {
    return {
      ok: false,
      message:
        "Has hecho demasiados intentos en poco tiempo. Vuelve a intentarlo en unos minutos.",
    }
  }

  // 1) Buscar el tenant por token (security definer: no necesita service role
  //    para saltar RLS, pero aquí ya estamos con service role).
  const { data: business, error: bErr } = await admin.rpc(
    "get_business_by_booking_token",
    { p_token: token },
  )

  const row = Array.isArray(business) ? business[0] : business
  if (bErr || !row) {
    return { ok: false, message: "Link inválido o expirado." }
  }
  const tenantId = row.tenant_id as string
  const businessName = (row.business_name as string | null) ?? null

  // Membresía / suspensión
  if (!row.is_active) {
    return { ok: false, message: "Este negocio no está aceptando reservas." }
  }
  if (
    row.membership_end_date &&
    new Date(row.membership_end_date) <
      new Date(new Date().toDateString())
  ) {
    return {
      ok: false,
      message: "El servicio de reservas no está disponible temporalmente.",
    }
  }

  // 2) Verificar que el servicio y el colaborador existan, estén activos y
  //    pertenezcan al tenant. Lo hacemos ANTES de tocar la DB del cliente
  //    para no dejar basura si la reserva es inválida.
  const [{ data: servicio, error: sErr }, { data: trabajador, error: tErr }] =
    await Promise.all([
      admin
        .from("servicios")
        .select("id, nombre, duracion_min, activo")
        .eq("id", parsed.data.servicioId)
        .eq("tenant_id", tenantId)
        .eq("activo", true)
        .maybeSingle(),
      admin
        .from("trabajadores")
        .select("id, nombre, activo")
        .eq("id", parsed.data.trabajadorId)
        .eq("tenant_id", tenantId)
        .eq("activo", true)
        .maybeSingle(),
    ])

  if (sErr || !servicio) {
    return { ok: false, message: "El servicio seleccionado no está disponible." }
  }
  if (tErr || !trabajador) {
    return {
      ok: false,
      message: "El colaborador seleccionado no está disponible.",
    }
  }

  // 3) Buscar cliente existente por email (dentro del tenant)
  const { data: existingCliente } = await admin
    .from("clientes")
    .select("id")
    .eq("tenant_id", tenantId)
    .eq("email", parsed.data.email)
    .maybeSingle()

  let clienteId: string
  if (existingCliente) {
    clienteId = existingCliente.id
  } else {
    const { data: newCliente, error: cErr } = await admin
      .from("clientes")
      .insert({
        tenant_id: tenantId,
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

  // 4) Crear la cita. El cliente solo elige hora de llegada.
  //    - Si el servicio tiene duración, horaFin = horaInicio + duración.
  //    - Si NO tiene duración, horaFin = horaInicio (cita puntual: el
  //      negocio confirma el tiempo real al atender).
  const duracion =
    typeof servicio.duracion_min === "number" && servicio.duracion_min > 0
      ? servicio.duracion_min
      : null
  const horaFin =
    duracion !== null
      ? (addMinutesToHHMM(parsed.data.horaInicio, duracion) ??
        parsed.data.horaInicio)
      : parsed.data.horaInicio

  const fechaHoraInicio = new Date(
    `${parsed.data.fecha}T${parsed.data.horaInicio}:00`,
  )
  const fechaHoraFin = new Date(`${parsed.data.fecha}T${horaFin}:00`)

  const { error: citaErr } = await admin.from("citas").insert({
    tenant_id: tenantId,
    cliente_id: clienteId,
    servicio_id: parsed.data.servicioId,
    trabajador_id: parsed.data.trabajadorId,
    fecha_hora_inicio: fechaHoraInicio.toISOString(),
    fecha_hora_fin: fechaHoraFin.toISOString(),
    estado: "agendada",
  })

  if (citaErr) {
    const overlap = overlapErrorMessage(
      citaErr as { code?: string; message?: string },
    )
    if (overlap) return { ok: false, message: overlap }
    return { ok: false, message: citaErr.message }
  }

  // 5) Registrar el intento exitoso (para rate-limit futuro).
  await admin.rpc("booking_attempts_log", { p_token: token, p_ip: ip })

  return {
    ok: true,
    message: businessName
      ? `Tu cita con ${businessName} ha sido agendada. Te contactaremos pronto para confirmar.`
      : "Tu cita ha sido agendada. Te contactaremos pronto para confirmar.",
  }
}
