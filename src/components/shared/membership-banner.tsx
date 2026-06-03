import { AlertTriangle, Ban, Clock } from "lucide-react"
import {
  membershipStatus,
  type MembershipStatus,
} from "@/lib/auth/membership"
import type { Profile } from "@/types/database"

interface MembershipBannerProps {
  profile: Profile | null
}

const copy: Record<
  Exclude<MembershipStatus, "active" | "lifetime">,
  { icon: typeof AlertTriangle; title: string; description: string }
> = {
  expired: {
    icon: Clock,
    title: "Tu membresía ha vencido",
    description:
      "Renueva con el administrador para seguir usando la plataforma. Tus datos están seguros.",
  },
  suspended: {
    icon: Ban,
    title: "Cuenta suspendida",
    description:
      "Tu cuenta ha sido suspendida temporalmente. Contacta al administrador.",
  },
}

export function MembershipBanner({ profile }: MembershipBannerProps) {
  const status = membershipStatus(profile)
  if (status === "active" || status === "lifetime") return null

  const config = copy[status as keyof typeof copy]
  if (!config) return null
  const Icon = config.icon

  return (
    <div className="mx-4 mt-4 flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 sm:mx-6 sm:mt-6">
      <Icon className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
      <div className="flex-1 space-y-0.5 text-sm">
        <p className="font-medium text-destructive">{config.title}</p>
        <p className="text-destructive/80">{config.description}</p>
      </div>
    </div>
  )
}
