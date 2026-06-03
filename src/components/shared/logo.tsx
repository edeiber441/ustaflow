import { cn } from "@/lib/utils"

interface LogoProps {
  className?: string
  /** Tamaño del cuadrado: por defecto w-8 h-8 como pediste */
  size?: "sm" | "md" | "lg"
  /** Si true, muestra también el texto al lado */
  showText?: boolean
}

const SIZE_MAP = {
  sm: { box: "h-7 w-7 text-xs", text: "text-base" },
  md: { box: "h-8 w-8 text-sm", text: "text-base" },
  lg: { box: "h-10 w-10 text-base", text: "text-lg" },
} as const

export function Logo({ className, size = "md", showText = true }: LogoProps) {
  const sz = SIZE_MAP[size]
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <div
        className={cn(
          "flex items-center justify-center rounded-md bg-black font-bold text-white",
          sz.box
        )}
        aria-hidden="true"
      >
        UF
      </div>
      {showText ? (
        <span className={cn("tracking-tight", sz.text)}>
          <span className="font-bold">Usta</span>
          <span className="font-light">Flow</span>
        </span>
      ) : null}
    </div>
  )
}
