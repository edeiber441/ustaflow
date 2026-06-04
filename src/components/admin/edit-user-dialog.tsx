"use client"

import { useState, useTransition } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Loader2, Pencil, ShieldCheck, User as UserIcon, UserCog } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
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
  editUserAction,
  type AdminActionResult,
  type AdminUser,
} from "@/app/(dashboard)/admin/actions"
import { editUserSchema, type EditUserInput } from "@/lib/validators/admin"

interface EditUserDialogProps {
  user: AdminUser
  onUpdated?: () => void
}

export function EditUserDialog({ user, onUpdated }: EditUserDialogProps) {
  const [open, setOpen] = useState(false)
  const [isPending, startTransition] = useTransition()
  const [serverError, setServerError] = useState<string | null>(null)

  const form = useForm<EditUserInput>({
    resolver: zodResolver(editUserSchema),
    defaultValues: {
      fullName: user.fullName ?? "",
      email: user.email === "(sin email)" ? "" : user.email,
      role: (user.role ?? "owner") as EditUserInput["role"],
      isActive: user.isActive,
    },
  })

  const handleOpenChange = (next: boolean) => {
    setOpen(next)
    if (!next) {
      form.reset()
      setServerError(null)
    }
  }

  const onSubmit = (data: EditUserInput) => {
    setServerError(null)
    const fd = new FormData()
    if (data.fullName) fd.append("fullName", data.fullName)
    fd.append("email", data.email)
    fd.append("role", data.role)
    fd.append("isActive", String(data.isActive))

    startTransition(async () => {
      const result: AdminActionResult = await editUserAction(user.id, fd)
      if (result.ok) {
        toast.success(result.message || "Usuario actualizado")
        handleOpenChange(false)
        onUpdated?.()
      } else {
        if (result.message) {
          setServerError(result.message)
          toast.error(result.message)
        }
        if (result.fieldErrors) {
          for (const [key, value] of Object.entries(result.fieldErrors)) {
            if (value?.[0]) {
              form.setError(key as keyof EditUserInput, { message: value[0] })
            }
          }
        }
      }
    })
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          aria-label={`Editar a ${user.email}`}
        >
          <Pencil className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Editar usuario</DialogTitle>
          <DialogDescription>
            Cambia nombre, email, rol y estado. Los cambios se aplican al
            instante.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            id="edit-user-form"
            onSubmit={form.handleSubmit(onSubmit)}
            className="space-y-4"
          >
            <FormField
              control={form.control}
              name="fullName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nombre completo</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="Nombre del usuario"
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

            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email</FormLabel>
                  <FormControl>
                    <Input
                      type="email"
                      placeholder="usuario@ejemplo.com"
                      autoComplete="off"
                      disabled={isPending || user.isAdmin}
                      {...field}
                    />
                  </FormControl>
                  {user.isAdmin ? (
                    <FormDescription>
                      No puedes cambiar el email de un administrador.
                    </FormDescription>
                  ) : null}
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="role"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Rol</FormLabel>
                  <Select
                    onValueChange={field.onChange}
                    value={field.value}
                    disabled={isPending || user.isAdmin}
                  >
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="owner">
                        <span className="inline-flex items-center gap-2">
                          <UserCog className="h-3.5 w-3.5" />
                          Owner (propietario)
                        </span>
                      </SelectItem>
                      <SelectItem value="worker">
                        <span className="inline-flex items-center gap-2">
                          <UserIcon className="h-3.5 w-3.5" />
                          Worker (colaborador)
                        </span>
                      </SelectItem>
                      <SelectItem value="superadmin">
                        <span className="inline-flex items-center gap-2">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Superadmin
                        </span>
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  {user.isAdmin ? (
                    <FormDescription>
                      El rol del administrador principal no se puede cambiar.
                    </FormDescription>
                  ) : null}
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="isActive"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Acceso</FormLabel>
                  <Select
                    onValueChange={(v) => field.onChange(v === "true")}
                    value={String(field.value)}
                    disabled={isPending || user.isAdmin}
                  >
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="true">Activo (puede entrar)</SelectItem>
                      <SelectItem value="false">Suspendido</SelectItem>
                    </SelectContent>
                  </Select>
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
          <Button type="submit" form="edit-user-form" disabled={isPending}>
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
