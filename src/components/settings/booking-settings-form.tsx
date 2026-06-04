"use client"

import { useState, useTransition } from "react"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  updateBookingSettingsAction,
  type SettingsActionResult,
} from "@/app/(dashboard)/settings/actions"

interface BookingSettingsFormProps {
  allowDoubleBooking: boolean
}

export function BookingSettingsForm({
  allowDoubleBooking,
}: BookingSettingsFormProps) {
  const [value, setValue] = useState<string>(
    allowDoubleBooking ? "true" : "false",
  )
  const [isPending, startTransition] = useTransition()

  const handleSave = () => {
    const fd = new FormData()
    fd.append("allowDoubleBooking", value)
    startTransition(async () => {
      const result: SettingsActionResult =
        await updateBookingSettingsAction(fd)
      if (result.ok) {
        toast.success(result.message || "Preferencias guardadas.")
      } else {
        toast.error(result.message || "Error al guardar las preferencias.")
        // Revertir al valor original
        setValue(allowDoubleBooking ? "true" : "false")
      }
    })
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <label
          htmlFor="allow-double-booking"
          className="text-sm font-medium leading-none"
        >
          Permitir reservas superpuestas
        </label>
        <Select
          value={value}
          onValueChange={setValue}
          disabled={isPending}
        >
          <SelectTrigger id="allow-double-booking" className="w-full sm:w-[280px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="false">No (recomendado)</SelectItem>
            <SelectItem value="true">Sí</SelectItem>
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">
          Si está activado, el sistema no bloqueará que un colaborador tenga
          varias citas en el mismo horario. Útil si quieres agendar varios
          servicios a la vez con un mismo colaborador.
        </p>
      </div>

      <div className="flex justify-end">
        <Button type="button" onClick={handleSave} disabled={isPending}>
          {isPending ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Guardando…
            </>
          ) : (
            "Guardar"
          )}
        </Button>
      </div>
    </div>
  )
}
