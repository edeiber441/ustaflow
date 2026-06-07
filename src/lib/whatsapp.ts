/**
 * Helpers para deep links a WhatsApp (wa.me) — sin Twilio, sin Meta Cloud.
 *
 * Por qué: en LATAM el canal #1 entre dueño de negocio y cliente es
 * WhatsApp. El Owner configura su número en /settings (con código de país,
 * sólo dígitos, sin "+") y cuando un cliente agenda por el link público,
 * creamos una notificación in-app con un botón que abre
 * `https://wa.me/{ownerNumber}?text={mensaje}`. El Owner decide si lo manda.
 *
 * Lo que NO hace este módulo: enviar mensajes, leer webhooks, etc.
 * Si en el futuro se quiere auto-enviar, se sustituye esta función por un
 * cliente Twilio/Meta y el resto del código (notification_bell, actions)
 * no cambia.
 */

/**
 * Normaliza un número a SOLO dígitos. Acepta:
 *  - "+57 300 123 4567"  -> "573001234567"
 *  - "(300) 123-4567"    -> "3001234567"
 *  - "300 1234 567"      -> "3001234567"
 *  - "wa.me/573001234567" -> "573001234567"
 *
 * Valida que el resultado tenga entre 7 y 20 dígitos (límite de
 * `wa.me/{n}`; números más largos no abren chat).
 */
export function normalizeWhatsappNumber(raw: string | null | undefined): string | null {
  if (!raw) return null
  const digits = raw.replace(/\D/g, "")
  if (digits.length < 7 || digits.length > 20) return null
  return digits
}

/**
 * Construye un `wa.me/{numero}?text={mensajeCodificado}` listo para abrir
 * en una nueva pestaña con `target="_blank" rel="noopener"`.
 *
 * Devuelve `null` si el número no es válido — así la UI decide ocultar
 * el botón en vez de mostrar uno roto.
 *
 * Antes de codificar, "limpia" el texto: elimina caracteres invisibles
 * problemáticos (ZWJ, variation selectors) que hacen que WhatsApp
 * muestre "?" en vez del emoji correspondiente. La función NO remueve
 * los emojis en sí — solo los modificadores Unicode que pueden romper
 * la renderización en dispositivos viejos.
 */
export function buildWhatsappLink(
  rawNumber: string | null | undefined,
  text: string,
): string | null {
  const number = normalizeWhatsappNumber(rawNumber)
  if (!number) return null
  return `https://wa.me/${number}?text=${encodeURIComponent(sanitizeForWhatsapp(text))}`
}

/**
 * Limpia un string para maximizar la compatibilidad con todos los
 * clientes de WhatsApp:
 *  - Elimina ZWJ (U+200D) — rompe secuencias emoji en muchos clientes.
 *  - Elimina variation selectors (U+FE00–U+FE0F) — pueden renderizarse
 *    como "?" en clientes que no entienden el selector.
 *
 * Los emojis base (🔔, 📅, 💰, etc.) NO se ven afectados: solo se
 * eliminan los modificadores invisibles que causan problemas.
 */
export function sanitizeForWhatsapp(text: string): string {
  return text
    .replace(/[\u200D]/g, "") // ZWJ
    .replace(/[\uFE00-\uFE0F]/g, "") // Variation Selectors
}

/**
 * Datos para construir el mensaje de WhatsApp cuando un cliente agenda
 * una cita por el link público. Todo opcional (un cliente puede no dejar
 * notas; un negocio puede no tener servicio) — el helper rellena lo que
 * tenga.
 */
export interface AppointmentMessageInput {
  clienteNombre: string | null
  clienteTelefono: string | null
  servicioNombre: string | null
  /** Fecha y hora LOCAL ya formateada (e.g. "lunes 7 de julio, 10:30"). */
  fechaHoraTexto: string
  trabajadorNombre: string | null
  precioTexto: string | null
  notas: string | null
  /** Nombre del negocio (e.g. "Peluquería Mateo"). */
  businessName: string | null
}

/**
 * Formatea un mensaje de WhatsApp en español para que el Owner lo mande
 * al cliente confirmando la reserva.
 *
 * El formato es deliberadamente corto: WhatsApp se trunca en la preview
 * (~65 chars en la notificación) y los usuarios no leen paredes de texto.
 *
 * IMPORTANTE: usamos SOLO emojis de un solo codepoint del set "Symbols"
 * (Unicode 6.0+) que se renderizan consistente en TODAS las versiones
 * de WhatsApp (móvil y web) en Android, iOS y Windows:
 *  - Evitamos ZWJ (zero-width joiner) como `👨‍💼` (man + ZWJ + briefcase)
 *    porque dispositivos viejos renderizan "?" para la ZWJ invisible.
 *  - Evitamos variation selectors (U+FE0F) como `✂️` (U+2702 + VS-16)
 *    porque algunos clientes lo renderizan como "X" en vez de tijeras.
 *  - Evitamos combinaciones de banderas (`🇨🇴`) por la misma razón.
 */
export function formatAppointmentMessage(input: AppointmentMessageInput): string {
  const greet = input.clienteNombre ? `Hola, ${input.clienteNombre}!` : "Hola!"
  const biz = input.businessName ?? "nuestro negocio"
  const lines: string[] = [
    `🔔 ${greet}`,
    `Tu reserva en ${biz} quedó agendada:`,
  ]

  if (input.servicioNombre) {
    lines.push(`✂ Servicio: ${input.servicioNombre}`)
  }
  lines.push(`📅 Fecha y hora: ${input.fechaHoraTexto}`)
  if (input.trabajadorNombre) {
    lines.push(`🙋 Con: ${input.trabajadorNombre}`)
  }
  if (input.precioTexto) {
    lines.push(`💰 Precio: ${input.precioTexto}`)
  }
  if (input.clienteTelefono) {
    lines.push(`📞 Tu teléfono: ${input.clienteTelefono}`)
  }
  if (input.notas?.trim()) {
    lines.push(`📝 Notas: ${input.notas.trim()}`)
  }
  lines.push("")
  lines.push(`Si necesitas cambiar algo, responde este mensaje. ¡Te esperamos!`)

  return lines.join("\n")
}

/* ------------------------------------------------------------------ */
/* Mensaje cliente → owner (flow "agendar por link público")          */
/* ------------------------------------------------------------------ */

export interface ClientToOwnerMessageInput {
  clienteNombre: string
  clienteTelefono: string
  servicioNombre: string | null
  /** Fecha y hora LOCAL ya formateada (e.g. "lunes 7 de julio, 10:30"). */
  fechaHoraTexto: string
  trabajadorNombre: string | null
  notas: string | null
  /** Nombre del negocio (e.g. "Peluquería Mateo"). */
  businessName: string | null
}

/**
 * Formatea un mensaje de WhatsApp en español para que el CLIENTE lo mande
 * al Owner justo después de agendar por el link público.
 *
 * Mismas reglas de compatibilidad que `formatAppointmentMessage`: solo
 * emojis de un solo codepoint (sin ZWJ, sin variation selectors).
 */
export function formatClientToOwnerMessage(
  input: ClientToOwnerMessageInput,
): string {
  const biz = input.businessName ?? "tu negocio"
  const lines: string[] = [
    `¡Hola! Acabo de agendar una cita en ${biz}.`,
    "",
    `👤 Mi nombre: ${input.clienteNombre}`,
    `📞 Mi teléfono: ${input.clienteTelefono}`,
  ]
  if (input.servicioNombre) {
    lines.push(`✂ Servicio: ${input.servicioNombre}`)
  }
  lines.push(`📅 Fecha y hora: ${input.fechaHoraTexto}`)
  if (input.trabajadorNombre) {
    lines.push(`🙋 Con: ${input.trabajadorNombre}`)
  }
  if (input.notas?.trim()) {
    lines.push(`📝 Notas: ${input.notas.trim()}`)
  }
  lines.push("")
  lines.push("¡Gracias, nos vemos!")

  return lines.join("\n")
}

/* ------------------------------------------------------------------ */
/* Mensaje cliente → owner (flow "pedido desde catálogo público")      */
/* ------------------------------------------------------------------ */

export interface CatalogOrderItem {
  nombre: string
  cantidad: number
  precioUnitarioTexto: string
  subtotalTexto: string
}

export interface CatalogOrderMessageInput {
  clienteNombre: string
  clienteTelefono: string
  clienteDireccion: string | null
  notas: string | null
  /** Nombre del negocio (e.g. "Peluquería Mateo"). */
  businessName: string | null
  items: CatalogOrderItem[]
  totalTexto: string
}

/**
 * Formatea un mensaje de WhatsApp en español para que el CLIENTE lo
 * mande al Owner desde el catálogo público (`/catalogo/{tenantId}`).
 *
 * Por qué NO se envía automáticamente:
 *   - El Owner decide si el número de WhatsApp es correcto y si el
 *     cliente escribió bien su teléfono/dirección.
 *   - WhatsApp Business API requiere opt-in explícito del cliente.
 *   - Es un canal comercial, no transaccional: queremos que el cliente
 *     clickeé "Enviar" con intención.
 *
 * Mismas reglas de compatibilidad que el resto de mensajes del módulo:
 * solo emojis de un solo codepoint (sin ZWJ, sin variation selectors).
 */
export function formatCatalogOrderMessage(
  input: CatalogOrderMessageInput,
): string {
  const biz = input.businessName ?? "tu negocio"
  const lines: string[] = [
    `¡Hola! Quiero hacer un pedido en ${biz}.`,
    "",
    `👤 Mi nombre: ${input.clienteNombre}`,
    `📞 Mi teléfono: ${input.clienteTelefono}`,
  ]
  if (input.clienteDireccion?.trim()) {
    lines.push(`📍 Dirección: ${input.clienteDireccion.trim()}`)
  }
  lines.push("")
  lines.push("🛒 Pedido:")
  for (const item of input.items) {
    const cant = Number.isFinite(item.cantidad) ? item.cantidad : 0
    lines.push(
      `• ${item.nombre} x${cant} — ${item.subtotalTexto} (${item.precioUnitarioTexto} c/u)`,
    )
  }
  lines.push("")
  lines.push(`💰 Total: ${input.totalTexto}`)
  if (input.notas?.trim()) {
    lines.push("")
    lines.push(`📝 Notas: ${input.notas.trim()}`)
  }
  lines.push("")
  lines.push("¡Gracias!")

  return lines.join("\n")
}
