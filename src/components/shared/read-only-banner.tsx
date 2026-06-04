import { Lock } from "lucide-react"

interface ReadOnlyBannerProps {
  reason: string
}

const MESSAGES: Record<string, string> = {
  inactive:
    "Tu membresía está inactiva. El negocio está en modo solo-lectura hasta reactivarla.",
  expired:
    "Tu membresía está vencida. El negocio está en modo solo-lectura hasta renovar.",
}

export function ReadOnlyBanner({ reason }: ReadOnlyBannerProps) {
  const msg = MESSAGES[reason] ?? MESSAGES.inactive
  return (
    <div
      role="status"
      aria-live="polite"
      className="border-b border-foreground/20 bg-foreground px-6 py-2 text-sm text-background"
    >
      <p className="flex items-center gap-2">
        <Lock className="h-4 w-4" />
        <span>
          <strong className="font-semibold">Modo solo-lectura.</strong> {msg}
        </span>
      </p>
    </div>
  )
}
