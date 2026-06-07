"use server"

import { headers } from "next/headers"
import { createAdminClient } from "@/lib/supabase/admin"
import { publicBookingSchema } from "@/lib/validators/booking"
import { notifyAppointmentCreated } from "@/app/(dashboard)/notifications/actions"
import {
  buildWhatsappLink,
  formatClientToOwnerMessage,
} from "@/lib/whatsapp"

export type PublicBookingResult = {
  ok: boolean
  message?: string
  fieldErrors?: Record<string, string[]>
  /**
   * Deep link a `wa.me/{ownerNumber}?text={msg}` para que el cliente
   * envíe un WhatsApp al Owner confirmando la reserva. Solo presente
   * cuando la reserva se creó con éxito Y el Owner configuró su número
   * de WhatsApp en /settings. El form público muestra un modal con un
   * botón verde que abre este link; si es null, no se muestra el modal.
   */
  whatsappLink?: string | null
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

/**
 * Combina `fecha` (YYYY-MM-DD) + `hora` (HH:MM) en un Date, interpretando
 * la hora en la zona horaria del cliente. El server (Vercel = UTC) no puede
 * usar `new Date("YYYY-MM-DDTHH:mm:00")` directamente porque JS lo asume
 * UTC. El cliente manda `tzOffsetMinutes` con la convención ISO (negativo
 * al OESTE de UTC, p.ej. -300 para Colombia). Si el cliente no lo manda
 * (ej. prueba desde curl), caemos al offset del server (UTC).
 */
function combineLocalDateTime(
  fecha: string,
  hora: string,
  formData: FormData,
): Date {
  const raw = formData.get("tzOffsetMinutes")
  const total = raw == null ? 0 : Number(raw)
  const sign = total >= 0 ? "+" : "-"
  const abs = Math.abs(total)
  const hh = String(Math.floor(abs / 60)).padStart(2, "0")
  const mm = String(abs % 60).padStart(2, "0")
  return new Date(`${fecha}T${hora}:00${sign}${hh}:${mm}`)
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
  // El RPC (migración 026) ya devuelve `whatsapp_number` filtrado por
  // is_active + membership_end_date. Si es null, el Owner no ha
  // configurado WhatsApp y no mostraremos el modal al cliente.
  const ownerWhatsapp = (row.whatsapp_number as string | null) ?? null

  // Membresía / suspensión (defensa en profundidad: la RPC ya filtra
  // por is_active + membership_end_date, pero si eso cambia en el
  // futuro, no queremos aceptar reservas de un tenant suspendido).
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

  // 3) Buscar cliente existente.
  //    - Si el visitante dio email, intentamos primero por email (más estable).
  //    - Si NO dio email, buscamos por celular dentro del tenant.
  //    - Si no existe, creamos uno nuevo. El email queda en NULL cuando
  //      el visitante no lo proporcionó (la columna es nullable).
  const trimmedEmail = parsed.data.email?.trim() || null
  const trimmedPhone = parsed.data.telefono.trim()

  let existingCliente: { id: string } | null = null
  if (trimmedEmail) {
    const { data } = await admin
      .from("clientes")
      .select("id")
      .eq("tenant_id", tenantId)
      .eq("email", trimmedEmail)
      .maybeSingle()
    existingCliente = data
  } else {
    const { data } = await admin
      .from("clientes")
      .select("id")
      .eq("tenant_id", tenantId)
      .eq("telefono", trimmedPhone)
      .maybeSingle()
    existingCliente = data
  }

  let clienteId: string
  if (existingCliente) {
    clienteId = existingCliente.id
  } else {
    const { data: newCliente, error: cErr } = await admin
      .from("clientes")
      .insert({
        tenant_id: tenantId,
        nombre: parsed.data.nombre,
        email: trimmedEmail,
        telefono: trimmedPhone,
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

  const fechaHoraInicio = combineLocalDateTime(
    parsed.data.fecha,
    parsed.data.horaInicio,
    formData,
  )
  const fechaHoraFin = combineLocalDateTime(
    parsed.data.fecha,
    horaFin,
    formData,
  )

  const { data: createdCita, error: citaErr } = await admin
    .from("citas")
    .insert({
      tenant_id: tenantId,
      cliente_id: clienteId,
      servicio_id: parsed.data.servicioId,
      trabajador_id: parsed.data.trabajadorId,
      fecha_hora_inicio: fechaHoraInicio.toISOString(),
      fecha_hora_fin: fechaHoraFin.toISOString(),
      estado: "agendada",
    })
    .select("id")
    .single()

  if (citaErr || !createdCita) {
    const overlap = overlapErrorMessage(
      citaErr as { code?: string; message: string },
    )
    if (overlap) return { ok: false, message: overlap }
    return { ok: false, message: citaErr?.message ?? "No se pudo crear la cita." }
  }

  // 5) Registrar el intento exitoso (para rate-limit futuro).
  await admin.rpc("booking_attempts_log", { p_token: token, p_ip: ip })

  // 6) Notificar al Owner. Si falla, no rompemos la reserva — la campanita
  //    es nice-to-have. Usamos Intl.DateTimeFormat con es-CO para el body.
  //    Reusamos la misma fecha formateada para construir el link de
  //    WhatsApp cliente → owner.
  let whatsappLink: string | null = null
  try {
    const fechaHoraTexto = new Intl.DateTimeFormat("es-CO", {
      weekday: "long",
      day: "numeric",
      month: "long",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(fechaHoraInicio)
    await notifyAppointmentCreated({
      tenantId,
      citaId: createdCita.id,
      clienteNombre: parsed.data.nombre?.trim() || null,
      clienteTelefono: parsed.data.telefono.trim() || null,
      servicioNombre: servicio.nombre ?? null,
      fechaHoraTexto,
      trabajadorNombre: trabajador.nombre ?? null,
    })

    // Construir el link de WhatsApp para que el cliente le escriba
    // directamente al Owner con el resumen. Si el Owner no configuró
    // WhatsApp, devolvemos null y el form NO muestra el modal.
    if (ownerWhatsapp) {
      const clientMessage = formatClientToOwnerMessage({
        clienteNombre: parsed.data.nombre?.trim() || "Cliente",
        clienteTelefono: parsed.data.telefono.trim(),
        servicioNombre: servicio.nombre ?? null,
        fechaHoraTexto,
        trabajadorNombre: trabajador.nombre ?? null,
        notas: parsed.data.notas?.trim() || null,
        businessName,
      })
      whatsappLink = buildWhatsappLink(ownerWhatsapp, clientMessage)
    }
  } catch (notifErr) {
    console.error("[booking] notifyAppointmentCreated failed:", notifErr)
  }

  return {
    ok: true,
    message: businessName
      ? `Tu cita con ${businessName} ha sido agendada. Te contactaremos pronto para confirmar.`
      : "Tu cita ha sido agendada. Te contactaremos pronto para confirmar.",
    whatsappLink,
  }
}
