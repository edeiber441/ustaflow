// Funciones puras — seguras para cliente y servidor.
// No importes nada de "next/headers" ni "@/lib/supabase/server" aquí.

export type MembershipStatus = "active" | "expired" | "suspended" | "lifetime"

export const MEMBERSHIP_PERIODS = [
  { value: "1 semana", days: 7 },
  { value: "2 semanas", days: 14 },
  { value: "1 mes", days: 30 },
  { value: "3 meses", days: 90 },
  { value: "6 meses", days: 180 },
  { value: "1 año", days: 365 },
] as const

export type PeriodValue =
  | (typeof MEMBERSHIP_PERIODS)[number]["value"]
  | "Vitalicio"
  | "Personalizado"

export function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr + "T00:00:00")
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}

export function endDateForPeriod(
  period: PeriodValue,
  startDate: string
): string | null {
  if (period === "Vitalicio") return null
  if (period === "Personalizado") return null
  const preset = MEMBERSHIP_PERIODS.find((p) => p.value === period)
  if (!preset) return null
  return addDays(startDate, preset.days)
}

export function membershipStatus(
  profile:
    | {
        is_active: boolean
        membership_end_date: string | null
        membership_start_date: string | null
      }
    | null
    | undefined,
  today: string = new Date().toISOString().slice(0, 10)
): MembershipStatus {
  if (!profile) return "expired"
  if (!profile.is_active) return "suspended"
  if (profile.membership_end_date === null) return "lifetime"
  if (profile.membership_end_date >= today) return "active"
  return "expired"
}

export function hasAccess(
  profile: Parameters<typeof membershipStatus>[0],
  isAdminUser: boolean,
  today?: string
): boolean {
  if (isAdminUser) return true
  const s = membershipStatus(profile, today)
  return s === "active" || s === "lifetime"
}
