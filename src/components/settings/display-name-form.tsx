"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Loader2 } from "lucide-react"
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
  displayNameSchema,
  type DisplayNameInput,
} from "@/lib/validators/settings"
import { updateDisplayNameAction } from "@/app/(dashboard)/settings/actions"

interface DisplayNameFormProps {
  defaultName: string
}

export function DisplayNameForm({ defaultName }: DisplayNameFormProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [serverError, setServerError] = useState<string | null>(null)

  const form = useForm<DisplayNameInput>({
    resolver: zodResolver(displayNameSchema),
    defaultValues: { displayName: defaultName },
  })

  const onSubmit = (data: DisplayNameInput) => {
    setServerError(null)
    const fd = new FormData()
    fd.append("displayName", data.displayName)
    startTransition(async () => {
      const result = await updateDisplayNameAction(fd)
      if (result.ok) {
        toast.success(result.message ?? "Nombre actualizado.")
        router.refresh()
      } else {
        if (result.message) {
          setServerError(result.message)
          toast.error(result.message)
        }
        if (result.fieldErrors) {
          for (const [key, value] of Object.entries(result.fieldErrors)) {
            if (value?.[0]) {
              form.setError(key as keyof DisplayNameInput, { message: value[0] })
            }
          }
        }
      }
    })
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <FormField
          control={form.control}
          name="displayName"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Tu nombre</FormLabel>
              <FormControl>
                <Input
                  placeholder="Ej. Camila"
                  autoComplete="off"
                  disabled={isPending}
                  {...field}
                />
              </FormControl>
              <FormDescription>
                Se usará para saludarte en el panel. Tu rol y los datos del
                negocio los configura el dueño.
              </FormDescription>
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

        <Button type="submit" disabled={isPending}>
          {isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Guardando…
            </>
          ) : (
            "Guardar"
          )}
        </Button>
      </form>
    </Form>
  )
}
