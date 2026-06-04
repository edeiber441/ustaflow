/**
 * Paletas de marca para el dashboard, link público y futuras ampliaciones.
 * Cada paleta define SOLO los tokens "accent" (primary + container + foreground).
 * Las superficies, bordes y texto principal se mantienen del tema Material 3
 * monocromático base para que la UI no se vuelva caótica.
 *
 * Formato: tokens CSS en HSL o hex. Aquí usamos hex para que coincida con
 * globals.css y sea fácil de inspeccionar.
 */

export type BrandColor = "default" | "azul" | "rosa" | "verde" | "cyan" | "morado" | "rojo"

export const BRAND_COLOR_OPTIONS: { value: BrandColor; label: string; swatch: string }[] = [
  { value: "default", label: "Clásico", swatch: "#000000" },
  { value: "azul",    label: "Azul",    swatch: "#2563eb" },
  { value: "rosa",    label: "Rosa",    swatch: "#ec4899" },
  { value: "verde",   label: "Verde",   swatch: "#16a34a" },
  { value: "cyan",    label: "Cyan",    swatch: "#0891b2" },
  { value: "morado",  label: "Morado",  swatch: "#7c3aed" },
  { value: "rojo",    label: "Rojo",    swatch: "#dc2626" },
]

/**
 * Paleta resuelta: cada entrada es un objeto que se inyecta como CSS
 * variable en `:root` (vía style inline en el layout).
 *  - primary            → color de marca principal (botones primarios, focus ring)
 *  - primary-hover      → primary con opacidad (hover)
 *  - primary-container  → tinte del color para fondos suaves (sidebar activo, hover)
 *  - on-primary         → color de texto sobre primary
 *  - on-primary-container → color de texto sobre primary-container
 *  - focus-ring         → ring de focus (usualmente igual a primary)
 */
export type ResolvedPalette = {
  primary: string
  primaryHover: string
  primaryContainer: string
  onPrimary: string
  onPrimaryContainer: string
  focusRing: string
}

export const DEFAULT_PALETTE: ResolvedPalette = {
  primary: "#000000",
  primaryHover: "#1a1a1a",
  primaryContainer: "#e5e7eb",
  onPrimary: "#ffffff",
  onPrimaryContainer: "#000000",
  focusRing: "#000000",
}

export const BRAND_PALETTES: Record<Exclude<BrandColor, "default">, ResolvedPalette> = {
  azul: {
    primary: "#2563eb",
    primaryHover: "#1d4ed8",
    primaryContainer: "#dbeafe",
    onPrimary: "#ffffff",
    onPrimaryContainer: "#1e3a8a",
    focusRing: "#2563eb",
  },
  rosa: {
    primary: "#ec4899",
    primaryHover: "#db2777",
    primaryContainer: "#fce7f3",
    onPrimary: "#ffffff",
    onPrimaryContainer: "#831843",
    focusRing: "#ec4899",
  },
  verde: {
    primary: "#16a34a",
    primaryHover: "#15803d",
    primaryContainer: "#dcfce7",
    onPrimary: "#ffffff",
    onPrimaryContainer: "#14532d",
    focusRing: "#16a34a",
  },
  cyan: {
    primary: "#0891b2",
    primaryHover: "#0e7490",
    primaryContainer: "#cffafe",
    onPrimary: "#ffffff",
    onPrimaryContainer: "#164e63",
    focusRing: "#0891b2",
  },
  morado: {
    primary: "#7c3aed",
    primaryHover: "#6d28d9",
    primaryContainer: "#ede9fe",
    onPrimary: "#ffffff",
    onPrimaryContainer: "#4c1d95",
    focusRing: "#7c3aed",
  },
  rojo: {
    primary: "#dc2626",
    primaryHover: "#b91c1c",
    primaryContainer: "#fee2e2",
    onPrimary: "#ffffff",
    onPrimaryContainer: "#7f1d1d",
    focusRing: "#dc2626",
  },
}

export function resolvePalette(brand: BrandColor | null | undefined): ResolvedPalette {
  if (!brand || brand === "default") return DEFAULT_PALETTE
  return BRAND_PALETTES[brand] ?? DEFAULT_PALETTE
}

export function isValidBrandColor(value: string | null | undefined): value is BrandColor {
  return (
    value === "default" ||
    value === "azul" ||
    value === "rosa" ||
    value === "verde" ||
    value === "cyan" ||
    value === "morado" ||
    value === "rojo"
  )
}

/**
 * Construye un objeto React `style` con las CSS variables del theme
 * que se aplican en un contenedor (p. ej. <html> o <main>).
 *
 *   <html style={themeStyle(palette)}>...</html>
 */
export function themeStyle(palette: ResolvedPalette): React.CSSProperties {
  return {
    ["--brand-primary" as never]: palette.primary,
    ["--brand-primary-hover" as never]: palette.primaryHover,
    ["--brand-primary-container" as never]: palette.primaryContainer,
    ["--brand-on-primary" as never]: palette.onPrimary,
    ["--brand-on-primary-container" as never]: palette.onPrimaryContainer,
    ["--brand-focus-ring" as never]: palette.focusRing,
  }
}

/**
 * Convierte un color hex a un string `oklch(...)` listo para CSS variables
 * de Tailwind 4. Útil si necesitamos mapear `primary` -> `--color-primary`
 * (no lo hacemos para mantener la simpleza, pero queda para futuro).
 */
export function hexToHsl(hex: string): string {
  const h = hex.replace("#", "")
  const r = parseInt(h.substring(0, 2), 16) / 255
  const g = parseInt(h.substring(2, 4), 16) / 255
  const b = parseInt(h.substring(4, 6), 16) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  let hh = 0
  let s = 0
  const l = (max + min) / 2
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    switch (max) {
      case r: hh = (g - b) / d + (g < b ? 6 : 0); break
      case g: hh = (b - r) / d + 2; break
      case b: hh = (r - g) / d + 4; break
    }
    hh /= 6
  }
  return `oklch(${Math.round(l * 100)}% ${Math.round(s * 100)}% ${Math.round(hh * 360)})`
}
