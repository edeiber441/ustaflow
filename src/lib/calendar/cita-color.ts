import type { Cita } from "@/types/database"

export type CitaColor = {
  /** Color de fondo suave (alpha baja) para el bloque de cita. */
  bg: string
  /** Color de borde izquierdo (alpha alta). */
  border: string
  /** Color del texto principal sobre ese fondo. */
  text: string
  /** Color de un dot pequeño de identificación. */
  dot: string
}

/**
 * Paleta estable de 8 colores pastel para diferenciar citas en el calendario.
 * Cada cita recibe un color determinístico basado en un HASH del
 * `servicio_id` (o `trabajador_id` como fallback). Esto significa:
 *   - El mismo servicio siempre se ve del mismo color.
 *   - Cambiar de servicio en la cita cambia el color automáticamente.
 *   - No requiere persistir el color en la BD.
 */
const APPOINTMENT_PALETTE: CitaColor[] = [
  { bg: "bg-sky-500/15",        border: "border-l-sky-500",        text: "text-sky-900 dark:text-sky-200",        dot: "bg-sky-500" },
  { bg: "bg-emerald-500/15",    border: "border-l-emerald-500",    text: "text-emerald-900 dark:text-emerald-200", dot: "bg-emerald-500" },
  { bg: "bg-rose-500/15",       border: "border-l-rose-500",       text: "text-rose-900 dark:text-rose-200",      dot: "bg-rose-500" },
  { bg: "bg-amber-500/15",      border: "border-l-amber-500",      text: "text-amber-900 dark:text-amber-200",    dot: "bg-amber-500" },
  { bg: "bg-violet-500/15",     border: "border-l-violet-500",     text: "text-violet-900 dark:text-violet-200",  dot: "bg-violet-500" },
  { bg: "bg-teal-500/15",       border: "border-l-teal-500",       text: "text-teal-900 dark:text-teal-200",      dot: "bg-teal-500" },
  { bg: "bg-indigo-500/15",     border: "border-l-indigo-500",     text: "text-indigo-900 dark:text-indigo-200",  dot: "bg-indigo-500" },
  { bg: "bg-orange-500/15",     border: "border-l-orange-500",     text: "text-orange-900 dark:text-orange-200",  dot: "bg-orange-500" },
]

/** Hash determinístico de un string (FNV-1a 32-bit) — barato y estable. */
function hash32(input: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/**
 * Devuelve un color estable para una cita, basado en su servicio (preferido)
 * o su colaborador. Si ninguno está definido, usa `cita.id`.
 *
 * IMPORTANTE: si la cita está `cancelada` o `no_asistio`, devolvemos colores
 * neutros grises/ámbar para que se distingan del resto (la paleta se aplica
 * SÓLO a citas activas: `agendada` o `completada`).
 */
export function getCitaColor(cita: Cita): CitaColor {
  if (cita.estado === "cancelada") {
    return {
      bg: "bg-muted",
      border: "border-l-muted-foreground/30",
      text: "text-muted-foreground line-through opacity-70",
      dot: "bg-muted-foreground/40",
    }
  }
  if (cita.estado === "no_asistio") {
    return {
      bg: "bg-amber-500/10",
      border: "border-l-amber-500/60",
      text: "text-amber-900 dark:text-amber-200",
      dot: "bg-amber-500",
    }
  }
  // agendada o completada → color por servicio / trabajador
  const key = cita.servicio_id || cita.trabajador_id || cita.id
  const idx = hash32(key) % APPOINTMENT_PALETTE.length
  return APPOINTMENT_PALETTE[idx]
}
