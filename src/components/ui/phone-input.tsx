"use client"

import * as React from "react"
import { cn } from "@/lib/utils"

/**
 * Input de celular con prefijo +57 fijo (Colombia).
 *
 * El usuario escribe SOLO los 10 dígitos del número (formato colombiano
 * estándar para móvil: 3XXXXXXXXX). El "+57" se prepende automáticamente
 * al valor del input al hacer submit, en el evento `onChange`.
 *
 * El valor que se propaga al padre (vía `onChange` o `onValueChange`) es
 * SIEMPRE el número COMPLETO con el prefijo (e.g. "+573001234567"), así
 * la base de datos guarda un valor canónico y los validators pueden
 * aplicarle regex consistente.
 *
 * Props:
 *  - `value`: número COMPLETO con prefijo (e.g. "+573001234567") o "".
 *  - `onChange`: React.ChangeEventHandler<HTMLInputElement> estándar.
 *  - `onValueChange?`: callback con el número COMPLETO (útil para
 *                      react-hook-form: `field.onChange(fullNumber)`).
 *  - Resto: se propagan al `<input>` subyacente.
 */
export interface PhoneInputProps
  extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    "value" | "onChange" | "type"
  > {
  value?: string
  onChange?: React.ChangeEventHandler<HTMLInputElement>
  onValueChange?: (fullNumber: string) => void
  /** Prefijo internacional. Default: "+57" (Colombia). */
  prefix?: string
}

/** Deja solo dígitos. */
function onlyDigits(s: string): string {
  return s.replace(/\D/g, "")
}

/**
 * Convierte un número completo (`"+573001234567"` o `"+57 300 123 4567"`)
 * a solo los dígitos posteriores al prefijo. Si el valor no empieza con
 * el prefijo, lo devuelve tal cual (compatibilidad hacia atrás con datos
 * legacy).
 */
function stripPrefix(fullNumber: string, prefix: string): string {
  const trimmed = fullNumber.trim()
  if (trimmed.startsWith(prefix)) {
    return onlyDigits(trimmed.slice(prefix.length))
  }
  return onlyDigits(trimmed)
}

export const PhoneInput = React.forwardRef<HTMLInputElement, PhoneInputProps>(
  function PhoneInput(
    { value = "", onChange, onValueChange, prefix = "+57", className, ...rest },
    ref,
  ) {
    // Lo que el usuario VE es solo la parte sin prefijo.
    const visible = React.useMemo(
      () => stripPrefix(value, prefix),
      [value, prefix],
    )

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value
      // 1) Elimina todo lo que no sea dígito.
      let digits = onlyDigits(raw)
      // 2) Cap a 10 dígitos (Colombian mobile).
      if (digits.length > 10) digits = digits.slice(0, 10)
      // 3) Re-compone con el prefijo.
      const fullNumber = digits.length > 0 ? `${prefix}${digits}` : ""

      // 4) Si el padre quiere un callback con el número completo, lo llama.
      onValueChange?.(fullNumber)
      if (onChange) {
        // Sintetiza un evento "como si" el input tuviera el valor completo.
        // (react-hook-form usa e.target.value, así que le pasamos el completo
        //  para que el validator vea "+571234567890" consistente.)
        const synthetic = Object.create(e)
        synthetic.target = { ...e.target, value: fullNumber, name: e.target.name }
        onChange(synthetic)
      }
    }

    return (
      <div
        className={cn(
          // `min-w-0` permite que el flex container se encoja por debajo
          // del tamaño mínimo natural del `<input>` cuando está dentro de
          // un grid/flex parent angosto (e.g. el worker dialog sm:max-w-md).
          "flex h-10 w-full min-w-0 items-center rounded-md border border-input bg-background text-sm ring-offset-background focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2",
          rest.disabled && "cursor-not-allowed opacity-50",
          className,
        )}
      >
        <span
          aria-hidden
          className="flex h-full shrink-0 items-center rounded-l-md border-r border-input bg-surface-container-low px-3 text-sm font-medium text-muted-foreground select-none"
        >
          {prefix}
        </span>
        <input
          {...rest}
          ref={ref}
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          value={visible}
          onChange={handleChange}
          placeholder="3001234567"
          maxLength={10}
          // `min-w-0` permite al input encogerse dentro del flex container.
          className="h-full min-w-0 flex-1 rounded-r-md bg-transparent px-3 py-2 text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
        />
      </div>
    )
  },
)
