"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import {
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  PlugZap,
  ShieldAlert,
  Trash2,
} from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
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
  factusSettingsSchema,
  type FactusSettingsInput,
} from "@/lib/validators/settings"
import {
  testFactusConnectionAction,
  updateFactusSettingsAction,
  type SettingsActionResult,
} from "@/app/(dashboard)/settings/actions"

interface FactusSettingsFormProps {
  /** Si ya hay credenciales guardadas, NO las mostramos. */
  hasSavedCreds: boolean
  /** Rango de numeración (Resolución DIAN) ya configurado, si existe. */
  numberingRangeId?: number | null
}

/**
 * Form de credenciales de Factus.
 *
 * - 4 campos password (Email, Password, Client ID, Client Secret).
 * - Permite REEMPLAZAR credenciales (pegar nuevos valores).
 * - Permite BORRAR credenciales (dejar los 4 vacíos y guardar).
 * - Botón "Probar conexión" llama a `testFactusConnectionAction`, que
 *   fuerza un refresh del access_token contra el sandbox de Factus.
 */
export function FactusSettingsForm({ hasSavedCreds, numberingRangeId }: FactusSettingsFormProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [isTesting, setIsTesting] = useState(false)
  const [reveal, setReveal] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const [testStatus, setTestStatus] = useState<string | null>(null)

  const form = useForm<FactusSettingsInput>({
    resolver: zodResolver(factusSettingsSchema),
    defaultValues: {
      factusUsername: "",
      factusPassword: "",
      factusClientId: "",
      factusClientSecret: "",
      factusNumberingRangeId:
        numberingRangeId != null ? String(numberingRangeId) : "",
    },
  })

  const onSubmit = (data: FactusSettingsInput) => {
    setServerError(null)
    setTestStatus(null)
    const fd = new FormData()
    fd.append("factusUsername", data.factusUsername ?? "")
    fd.append("factusPassword", data.factusPassword ?? "")
    fd.append("factusClientId", data.factusClientId ?? "")
    fd.append("factusClientSecret", data.factusClientSecret ?? "")
    fd.append("factusNumberingRangeId", data.factusNumberingRangeId ?? "")
    startTransition(async () => {
      const result: SettingsActionResult = await updateFactusSettingsAction(fd)
      if (result.ok) {
        toast.success(result.message ?? "Credenciales guardadas.")
        form.reset({
          factusUsername: "",
          factusPassword: "",
          factusClientId: "",
          factusClientSecret: "",
          factusNumberingRangeId: data.factusNumberingRangeId ?? "",
        })
        setReveal(false)
        router.refresh()
      } else {
        if (result.message) {
          setServerError(result.message)
          toast.error(result.message)
        }
        if (result.fieldErrors) {
          for (const [key, value] of Object.entries(result.fieldErrors)) {
            if (value?.[0]) {
              form.setError(key as keyof FactusSettingsInput, { message: value[0] })
            }
          }
        }
      }
    })
  }

  function handleRemove() {
    setServerError(null)
    setTestStatus(null)
    const fd = new FormData()
    fd.append("factusUsername", "")
    fd.append("factusPassword", "")
    fd.append("factusClientId", "")
    fd.append("factusClientSecret", "")
    startTransition(async () => {
      const result: SettingsActionResult = await updateFactusSettingsAction(fd)
      if (result.ok) {
        toast.success("Credenciales de Factus eliminadas.")
        form.reset({
          factusUsername: "",
          factusPassword: "",
          factusClientId: "",
          factusClientSecret: "",
        })
        setReveal(false)
        router.refresh()
      } else {
        toast.error(result.message ?? "Error al eliminar.")
      }
    })
  }

  function handleTestConnection() {
    setServerError(null)
    setTestStatus(null)
    setIsTesting(true)
    startTransition(async () => {
      const result: SettingsActionResult = await testFactusConnectionAction()
      setIsTesting(false)
      if (result.ok) {
        setTestStatus(result.message ?? "Conexión OK.")
        toast.success(result.message ?? "Conexión OK.")
        router.refresh()
      } else {
        const msg = result.message ?? "No se pudo conectar con Factus."
        setServerError(msg)
        toast.error(msg)
      }
    })
  }

  return (
    <div className="space-y-5">
      <div
        className="flex items-start gap-2 rounded-md border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground"
        role="status"
      >
        <KeyRound className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <p>
          {hasSavedCreds
            ? "Ya hay credenciales de Factus configuradas para este negocio. Pega nuevas credenciales para reemplazarlas."
            : "Aún no has configurado credenciales de Factus. Sin ellas no podrás emitir facturas electrónicas."}
        </p>
      </div>

      <Form {...form}>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="space-y-3"
          autoComplete="off"
        >
          <FormField
            control={form.control}
            name="factusUsername"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Email (Username)</FormLabel>
                <FormControl>
                  <Input
                    type={reveal ? "text" : "password"}
                    placeholder={hasSavedCreds ? "••••••••••" : "usuario@correo.com"}
                    autoComplete="off"
                    spellCheck={false}
                    disabled={isPending || isTesting}
                    {...field}
                    value={field.value ?? ""}
                  />
                </FormControl>
                <FormDescription>
                  Email con el que inicias sesión en Factus.
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="factusPassword"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Password</FormLabel>
                <FormControl>
                  <Input
                    type={reveal ? "text" : "password"}
                    placeholder={hasSavedCreds ? "••••••••••" : "Contraseña de Factus"}
                    autoComplete="new-password"
                    spellCheck={false}
                    disabled={isPending || isTesting}
                    {...field}
                    value={field.value ?? ""}
                  />
                </FormControl>
                <FormDescription>
                  Contraseña de tu cuenta de Factus. Se envía cifrada y nunca
                  se muestra después de guardar.
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="factusClientId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Client ID</FormLabel>
                <FormControl>
                  <Input
                    type={reveal ? "text" : "password"}
                    placeholder={hasSavedCreds ? "••••••••••" : "Client ID de la app"}
                    autoComplete="off"
                    spellCheck={false}
                    disabled={isPending || isTesting}
                    {...field}
                    value={field.value ?? ""}
                  />
                </FormControl>
                <FormDescription>
                  Identificador de la aplicación OAuth2 (lo entrega Factus al
                  registrar tu integración).
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="factusClientSecret"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Client Secret</FormLabel>
                <FormControl>
                  <Input
                    type={reveal ? "text" : "password"}
                    placeholder={hasSavedCreds ? "••••••••••" : "Client Secret de la app"}
                    autoComplete="new-password"
                    spellCheck={false}
                    disabled={isPending || isTesting}
                    {...field}
                    value={field.value ?? ""}
                  />
                </FormControl>
                <FormDescription>
                  Secreto OAuth2. Se guarda encriptado a nivel de fila (RLS).
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="factusNumberingRangeId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Rango de numeración (Resolución DIAN)</FormLabel>
                <FormControl>
                  <Input
                    type="text"
                    inputMode="numeric"
                    placeholder="Ej: 8"
                    autoComplete="off"
                    spellCheck={false}
                    disabled={isPending || isTesting}
                    {...field}
                    value={field.value ?? ""}
                  />
                </FormControl>
                <FormDescription>
                  ID del rango de numeración asociado a tu Resolución DIAN.
                  Lo obtienes en el panel de Factus o con{" "}
                  <span className="font-mono">GET /v2/numbering-ranges</span>.
                  Requerido para emitir.
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />

          {testStatus ? (
            <p
              role="status"
              className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300"
            >
              {testStatus}
            </p>
          ) : null}

          {serverError ? (
            <p
              role="alert"
              className="rounded-md border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive"
            >
              {serverError}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
              <ShieldAlert className="mt-0.5 h-3 w-3 shrink-0" />
              <span>
                Las credenciales se guardan cifradas en la base de datos y solo
                se muestran enmascaradas.
              </span>
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setReveal((v) => !v)}
                disabled={isPending || isTesting}
                aria-label={reveal ? "Ocultar credenciales" : "Mostrar credenciales"}
              >
                {reveal ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
                {reveal ? "Ocultar" : "Mostrar"}
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleTestConnection}
                disabled={isPending || isTesting || !hasSavedCreds}
                title={
                  hasSavedCreds
                    ? "Probar la conexión con el sandbox de Factus"
                    : "Guarda las credenciales primero"
                }
              >
                {isTesting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <PlugZap className="h-4 w-4" />
                )}
                Probar conexión
              </Button>

              {hasSavedCreds ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleRemove}
                  disabled={isPending || isTesting}
                  className="text-muted-foreground"
                >
                  {isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4" />
                  )}
                  Quitar
                </Button>
              ) : null}

              <Button type="submit" size="sm" disabled={isPending || isTesting}>
                {isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Guardando…
                  </>
                ) : (
                  "Guardar credenciales"
                )}
              </Button>
            </div>
          </div>
        </form>
      </Form>
    </div>
  )
}
