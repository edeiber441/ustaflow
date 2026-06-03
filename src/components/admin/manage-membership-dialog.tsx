"use client"

import { useState, useTransition, useMemo } from "react"
import { useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Loader2, Settings2 } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  updateMembershipAction,
  type AdminActionResult,
} from "@/app/(dashboard)/admin/actions"
import {
  updateMembershipSchema,
  type UpdateMembershipInput,
} from "@/lib/validators/admin"
import {
  MEMBERSHIP_PERIODS,
  endDateForPeriod,
  membershipStatus,
} from "@/lib/auth/membership"
import type { AdminUser } from "@/app/(dashboard)/admin/actions"

interface ManageMembershipDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  user: AdminUser
  onUpdated?: () => void
}

const PERIOD_PRESET_VALUES = MEMBERSHIP_PERIODS.map((p) => p.value)

const ALL_PERIODS = [
  ...PERIOD_PRESET_VALUES.map((v) => ({ value: v, label: v })),
  { value: "Personalizado", label: "Personalizado (elegir fecha)" },
  { value: "Vitalicio", label: "Vitalicio (sin vencimiento)" },
] as const

function formatDate(iso: string | null): string {
  if (!iso) return "—"
  return new Date(iso + (iso.length === 10 ? "T00:00:00" : "")).toLocaleDateString("es-ES", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  })
}

export function ManageMembershipDialog({
  open,
  onOpenChange,
  user,
  onUpdated,
}: ManageMembershipDialogProps) {
  const [isPending, startTransition] = useTransition()
  const [serverError, setServerError] = useState<string | null>(null)

  const initialPeriod = useMemo(() => {
    if (user.membershipPeriod && user.membershipPeriod !== "Personalizado") {
      // Si es uno de los presets conocidos, úsalo; si no, personalizado
      if (ALL_PERIODS.some((p) => p.value === user.membershipPeriod)) {
        return user.membershipPeriod
      }
    }
    if (user.membershipEndDate === null && user.membershipPeriod === "Vitalicio") {
      return "Vitalicio"
    }
    if (user.membershipEndDate) return "Personalizado"
    return "1 mes"
  }, [user])

  const form = useForm<UpdateMembershipInput>({
    resolver: zodResolver(updateMembershipSchema),
    defaultValues: {
      period: initialPeriod as UpdateMembershipInput["period"],
      customEndDate: user.membershipEndDate ?? "",
      isActive: user.isActive,
      notes: user.notes ?? "",
      businessName: user.businessName ?? "",
    },
  })

  const reset = () => {
    form.reset()
    setServerError(null)
  }

  const handleOpenChange = (next: boolean) => {
    if (!next) reset()
    onOpenChange(next)
  }

  const period = useWatch({ control: form.control, name: "period" })
  const customEndDateWatched = useWatch({ control: form.control, name: "customEndDate" })
  const isActiveWatched = useWatch({ control: form.control, name: "isActive" })
  const startDate = user.membershipStartDate ?? new Date().toISOString().slice(0, 10)
  const computedEndDate = useMemo(() => {
    if (period === "Vitalicio") return null
    if (period === "Personalizado") {
      return customEndDateWatched || null
    }
    return endDateForPeriod(
      period as (typeof MEMBERSHIP_PERIODS)[number]["value"] | "Vitalicio" | "Personalizado",
      startDate
    )
  }, [period, startDate, customEndDateWatched])

  const previewStatus = membershipStatus({
    is_active: Boolean(isActiveWatched),
    membership_end_date: computedEndDate,
    membership_start_date: startDate,
  })

  const onSubmit = (data: UpdateMembershipInput) => {
    setServerError(null)
    const fd = new FormData()
    fd.append("period", data.period)
    if (data.customEndDate) fd.append("customEndDate", data.customEndDate)
    fd.append("isActive", String(data.isActive))
    if (data.notes) fd.append("notes", data.notes)
    if (data.businessName) fd.append("businessName", data.businessName)

    startTransition(async () => {
      const result: AdminActionResult = await updateMembershipAction(
        user.id,
        fd
      )
      if (result.ok) {
        toast.success(result.message || "Membresía actualizada")
        onUpdated?.()
        handleOpenChange(false)
      } else {
        if (result.message) {
          setServerError(result.message)
          toast.error(result.message)
        }
        if (result.fieldErrors) {
          for (const [key, value] of Object.entries(result.fieldErrors)) {
            if (value?.[0]) {
              form.setError(key as keyof UpdateMembershipInput, {
                message: value[0],
              })
            }
          }
        }
      }
    })
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Settings2 className="h-5 w-5" />
            Gestionar membresía
          </DialogTitle>
          <DialogDescription>
            <span className="font-medium text-foreground">{user.email}</span>
            {user.businessName ? ` · ${user.businessName}` : ""}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            id="membership-form"
            onSubmit={form.handleSubmit(onSubmit)}
            className="space-y-4"
          >
            <FormField
              control={form.control}
              name="businessName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nombre del negocio</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="Ej: Estética María"
                      autoComplete="off"
                      disabled={isPending}
                      {...field}
                      value={field.value ?? ""}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="period"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Periodo</FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      value={field.value}
                      disabled={isPending}
                    >
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {ALL_PERIODS.map((p) => (
                          <SelectItem key={p.value} value={p.value}>
                            {p.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {period === "Personalizado" ? (
                <FormField
                  control={form.control}
                  name="customEndDate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Vence el</FormLabel>
                      <FormControl>
                        <Input
                          type="date"
                          disabled={isPending}
                          {...field}
                          value={field.value ?? ""}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ) : null}
            </div>

            <div className="rounded-md border bg-muted/30 p-3 text-xs">
              <p>
                <span className="font-medium">Inicio:</span> {formatDate(user.membershipStartDate ?? null)}
                {" · "}
                <span className="font-medium">Vence:</span>{" "}
                {computedEndDate ? formatDate(computedEndDate) : "Nunca (vitalicio)"}
              </p>
              <p className="mt-1">
                Estado resultante: <Badge variant={previewStatus === "active" || previewStatus === "lifetime" ? "default" : "secondary"} className="ml-1 text-[10px]">{previewStatus}</Badge>
              </p>
            </div>

            <FormField
              control={form.control}
              name="isActive"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Acceso</FormLabel>
                  <Select
                    onValueChange={(v) => field.onChange(v === "true")}
                    value={String(field.value)}
                    disabled={isPending}
                  >
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="true">Activo (puede usar la app)</SelectItem>
                      <SelectItem value="false">Suspendido (no puede entrar)</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormDescription>
                    Suspender equivale a &ldquo;congelar&rdquo; la cuenta sin eliminarla.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Notas internas</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Pagos, renovaciones, observaciones…"
                      rows={2}
                      disabled={isPending}
                      {...field}
                      value={field.value ?? ""}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {serverError ? (
              <p
                role="alert"
                className="rounded-md border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive"
              >
                {serverError}
              </p>
            ) : null}
          </form>
        </Form>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={isPending}
          >
            Cancelar
          </Button>
          <Button type="submit" form="membership-form" disabled={isPending}>
            {isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Guardando…
              </>
            ) : (
              "Guardar cambios"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
