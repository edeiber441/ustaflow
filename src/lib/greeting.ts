/**
 * Devuelve un saludo según la hora local:
 *  - 05:00–11:59 → "Buenos días"
 *  - 12:00–18:59 → "Buenas tardes"
 *  - 19:00–04:59 → "Buenas noches"
 */
export function getGreeting(date: Date = new Date()): string {
  const hour = date.getHours()
  if (hour >= 5 && hour < 12) return "Buenos días"
  if (hour >= 12 && hour < 19) return "Buenas tardes"
  return "Buenas noches"
}

/** Devuelve el nombre a usar para el saludo (parte antes del @ del email). */
export function greetingNameFromEmail(email: string | null | undefined): string {
  if (!email) return ""
  const local = email.split("@")[0] ?? ""
  // Capitaliza primera letra, minúsculas el resto
  if (local.length === 0) return ""
  return local.charAt(0).toUpperCase() + local.slice(1).toLowerCase()
}
