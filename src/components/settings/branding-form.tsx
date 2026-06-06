"use client"

import { useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { ImageIcon, Loader2, MessageCircle, Trash2, Upload } from "lucide-react"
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { BRAND_COLOR_OPTIONS, type BrandColor } from "@/lib/branding/colors"
import {
  DOCUMENT_TYPE_OPTIONS,
  type DocumentType,
} from "@/types/database"
import {
  brandingSchema,
  validateLogoFile,
  type BrandingInput,
} from "@/lib/validators/settings"
import {
  removeLogoAction,
  updateBrandingAction,
  uploadLogoAction,
} from "@/app/(dashboard)/settings/actions"

interface BrandingFormProps {
  businessName: string | null
  ownerDisplayName: string | null
  brandColor: BrandColor
  logoUrl: string | null
  ownerDocumentType: string | null
  ownerDocumentNumber: string | null
  /** WhatsApp del Owner en formato internacional SIN "+" (migración 024). */
  whatsappNumber: string | null
}

export function BrandingForm({
  businessName,
  ownerDisplayName,
  brandColor,
  logoUrl,
  ownerDocumentType,
  ownerDocumentNumber,
  whatsappNumber,
}: BrandingFormProps) {
  const router = useRouter()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [isPending, startTransition] = useTransition()
  const [isUploading, setIsUploading] = useState(false)
  const [isRemoving, setIsRemoving] = useState(false)
  const [localLogo, setLocalLogo] = useState<string | null>(logoUrl)

  const form = useForm<BrandingInput>({
    resolver: zodResolver(brandingSchema),
    defaultValues: {
      businessName: businessName ?? "",
      ownerDisplayName: ownerDisplayName ?? "",
      brandColor,
      ownerDocumentType: (ownerDocumentType ?? "") as
        | DocumentType
        | ""
        | undefined,
      ownerDocumentNumber: ownerDocumentNumber ?? "",
      whatsappNumber: whatsappNumber ?? "",
    },
  })

  const onSubmit = (data: BrandingInput) => {
    const fd = new FormData()
    fd.append("businessName", data.businessName ?? "")
    fd.append("ownerDisplayName", data.ownerDisplayName)
    fd.append("brandColor", data.brandColor)
    fd.append("ownerDocumentType", data.ownerDocumentType ?? "")
    fd.append("ownerDocumentNumber", data.ownerDocumentNumber ?? "")
    fd.append("whatsappNumber", data.whatsappNumber ?? "")

    startTransition(async () => {
      const result = await updateBrandingAction(fd)
      if (result.ok) {
        toast.success(result.message ?? "Branding guardado.")
        // Refrescar para que el layout del servidor re-lea las CSS vars
        router.refresh()
      } else {
        if (result.message) toast.error(result.message)
        if (result.fieldErrors) {
          for (const [key, value] of Object.entries(result.fieldErrors)) {
            if (value?.[0]) {
              form.setError(key as keyof BrandingInput, { message: value[0] })
            }
          }
        }
      }
    })
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const validation = validateLogoFile(file)
    if (!validation.ok) {
      toast.error(validation.error)
      e.target.value = ""
      return
    }
    const fd = new FormData()
    fd.append("logo", file)
    setIsUploading(true)
    startTransition(async () => {
      const result = await uploadLogoAction(fd)
      setIsUploading(false)
      e.target.value = ""
      if (result.ok && result.logoUrl) {
        setLocalLogo(result.logoUrl)
        toast.success(result.message ?? "Logo subido.")
        router.refresh()
      } else {
        toast.error(result.message ?? "Error al subir el logo.")
      }
    })
  }

  const handleRemoveLogo = () => {
    setIsRemoving(true)
    startTransition(async () => {
      const result = await removeLogoAction()
      setIsRemoving(false)
      if (result.ok) {
        setLocalLogo(null)
        toast.success(result.message ?? "Logo eliminado.")
        router.refresh()
      } else {
        toast.error(result.message ?? "Error al eliminar el logo.")
      }
    })
  }

  return (
    <div className="space-y-6">
      {/* Logo upload */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-surface-container-low">
          {localLogo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={localLogo}
              alt="Logo del negocio"
              className="h-full w-full object-contain"
            />
          ) : (
            <ImageIcon className="h-8 w-8 text-muted-foreground" />
          )}
        </div>
        <div className="flex-1 space-y-2">
          <p className="text-sm font-medium text-foreground">Logo del negocio</p>
          <p className="text-xs text-muted-foreground">
            PNG, JPG, WebP o SVG. Máximo 5 MB. Se mostrará en la cabecera del
            panel y en la página pública de reservas.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading || isRemoving}
            >
              {isUploading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              {localLogo ? "Cambiar logo" : "Subir logo"}
            </Button>
            {localLogo ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleRemoveLogo}
                disabled={isUploading || isRemoving}
                className="text-muted-foreground"
              >
                {isRemoving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
                Quitar
              </Button>
            ) : null}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>
        </div>
      </div>

      <div className="h-px bg-border" />

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <FormField
            control={form.control}
            name="businessName"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Nombre del negocio</FormLabel>
                <FormControl>
                  <Input
                    placeholder="Ej. Mi Negocio"
                    autoComplete="off"
                    disabled={isPending}
                    {...field}
                    value={field.value ?? ""}
                  />
                </FormControl>
                <FormDescription>
                  Se muestra en la página pública de reservas y en la cabecera
                  del panel.
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="ownerDisplayName"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Tu nombre (saludo en el panel)</FormLabel>
                <FormControl>
                  <Input
                    placeholder="Ej. Mateo"
                    autoComplete="off"
                    disabled={isPending}
                    {...field}
                    value={field.value ?? ""}
                  />
                </FormControl>
                <FormDescription>
                  Cómo quieres que te salude el panel en el inicio.
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="brandColor"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Color de marca</FormLabel>
                <FormDescription>
                  Se aplica a los botones, el ítem activo del menú y los
                  acentos. Tus colaboradores verán el mismo color.
                </FormDescription>
                <FormControl>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {BRAND_COLOR_OPTIONS.map((opt) => {
                      const active = field.value === opt.value
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => field.onChange(opt.value)}
                          disabled={isPending}
                          aria-label={opt.label}
                          aria-pressed={active}
                          className={cn(
                            "group flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm transition-all",
                            "hover:border-foreground/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            active
                              ? "border-foreground/60 ring-1 ring-foreground/20"
                              : "border-border",
                          )}
                        >
                          <span
                            className="h-5 w-5 rounded-full border border-border"
                            style={{ backgroundColor: opt.swatch }}
                            aria-hidden
                          />
                          <span
                            className={cn(
                              "text-sm",
                              active ? "font-medium text-foreground" : "text-muted-foreground",
                            )}
                          >
                            {opt.label}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <div className="space-y-2 rounded-md border border-dashed bg-muted/30 p-3">
            <p className="text-xs font-medium text-foreground">
              Documento del dueño (opcional)
            </p>
            <p className="text-xs text-muted-foreground">
              Se muestra en la cabecera de tus facturas como identificación
              fiscal cuando tu negocio no tiene NIT propio. Si tienes NIT
              configurado, ese tiene prioridad.
            </p>
            <div className="grid gap-3 sm:grid-cols-[180px_1fr]">
              <FormField
                control={form.control}
                name="ownerDocumentType"
                render={({ field }) => (
                  <FormItem>
                    <Select
                      onValueChange={field.onChange}
                      value={field.value || "__none__"}
                      disabled={isPending}
                    >
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Tipo de doc." />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="__none__">
                          — Sin documento —
                        </SelectItem>
                        {DOCUMENT_TYPE_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.value} · {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="ownerDocumentNumber"
                render={({ field }) => (
                  <FormItem>
                    <FormControl>
                      <Input
                        placeholder="Número (sin puntos ni comas)"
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
            </div>
          </div>

          <div className="space-y-2 rounded-md border border-dashed bg-muted/30 p-3">
            <p className="flex items-center gap-1.5 text-xs font-medium text-foreground">
              <MessageCircle className="h-3.5 w-3.5" />
              Tu WhatsApp (opcional)
            </p>
            <p className="text-xs text-muted-foreground">
              Lo usamos para abrir WhatsApp con un mensaje pre-escrito cuando
              recibes una reserva. No se envía automáticamente — tú decides si
              mandarlo.
            </p>
            <FormField
              control={form.control}
              name="whatsappNumber"
              render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <Input
                      placeholder="Ej. 573001234567 (con código de país, sin +)"
                      inputMode="tel"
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
          </div>

          <div className="flex justify-end">
            <Button type="submit" disabled={isPending}>
              {isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Guardando…
                </>
              ) : (
                "Guardar cambios"
              )}
            </Button>
          </div>
        </form>
      </Form>
    </div>
  )
}
