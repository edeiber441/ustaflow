"use client"

import { useState, useTransition, useOptimistic } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Bell, Check, MessageCircle } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"
import { buildWhatsappLink, formatAppointmentMessage } from "@/lib/whatsapp"
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
  type NotificationListItem,
} from "@/app/(dashboard)/notifications/actions"
import { toast } from "sonner"

interface NotificationBellProps {
  initialItems: NotificationListItem[]
  initialUnreadCount: number
  /**
   * WhatsApp del Owner. Si es null, el botón "Enviar por WhatsApp" se oculta
   * (no queremos mostrar un link roto).
   */
  ownerWhatsapp: string | null
  /** Nombre del negocio — para personalizar el mensaje de WhatsApp. */
  businessName: string | null
}

type OptimisticAction =
  | { type: "markAllRead" }
  | { type: "markRead"; id: string }
  | { type: "markReadAndLink"; id: string }

function isAppointmentCreated(
  item: NotificationListItem,
): boolean {
  return item.type === "appointment_created"
}

function getAppointmentMetadata(item: NotificationListItem): {
  clienteNombre: string | null
  clienteTelefono: string | null
  servicioNombre: string | null
  fechaHoraTexto: string | null
  trabajadorNombre: string | null
} {
  const m = item.metadata as Record<string, unknown> | null
  return {
    clienteNombre: (m?.clienteNombre as string | null) ?? null,
    clienteTelefono: (m?.clienteTelefono as string | null) ?? null,
    servicioNombre: (m?.servicioNombre as string | null) ?? null,
    fechaHoraTexto: (m?.fechaHoraTexto as string | null) ?? null,
    trabajadorNombre: (m?.trabajadorNombre as string | null) ?? null,
  }
}

function timeAgo(iso: string): string {
  const then = new Date(iso).getTime()
  const now = Date.now()
  const diffSec = Math.max(0, Math.round((now - then) / 1000))
  if (diffSec < 60) return "hace un momento"
  const min = Math.round(diffSec / 60)
  if (min < 60) return `hace ${min} min`
  const h = Math.round(min / 60)
  if (h < 24) return `hace ${h} h`
  const d = Math.round(h / 24)
  if (d < 7) return `hace ${d} d`
  return new Date(iso).toLocaleDateString("es-CO", {
    day: "numeric",
    month: "short",
  })
}

export function NotificationBell({
  initialItems,
  initialUnreadCount,
  ownerWhatsapp,
  businessName,
}: NotificationBellProps) {
  const router = useRouter()
  const [, startTransition] = useTransition()
  const [open, setOpen] = useState(false)

  // Optimistic state: marcamos como leída en el render y reconciliamos
  // con la respuesta del server. Si el server falla, el siguiente
  // router.refresh() re-leerá la realidad.
  const [optimisticState, applyOptimistic] = useOptimistic(
    { items: initialItems, unreadCount: initialUnreadCount },
    (state, action: OptimisticAction) => {
      if (action.type === "markAllRead") {
        return {
          items: state.items.map((i) =>
            i.read_at ? i : { ...i, read_at: new Date().toISOString() },
          ),
          unreadCount: 0,
        }
      }
      if (action.type === "markRead" || action.type === "markReadAndLink") {
        return {
          items: state.items.map((i) =>
            i.id === action.id && !i.read_at
              ? { ...i, read_at: new Date().toISOString() }
              : i,
          ),
          unreadCount: Math.max(0, state.unreadCount - 1),
        }
      }
      return state
    },
  )

  const handleMarkRead = (id: string, alsoOpenLink: boolean) => {
    startTransition(async () => {
      applyOptimistic(
        alsoOpenLink ? { type: "markReadAndLink", id } : { type: "markRead", id },
      )
      const res = await markNotificationReadAction(id)
      if (!res.ok) {
        toast.error(res.message ?? "No se pudo marcar como leída.")
      }
    })
  }

  const handleMarkAllRead = () => {
    if (optimisticState.unreadCount === 0) return
    startTransition(async () => {
      applyOptimistic({ type: "markAllRead" })
      const res = await markAllNotificationsReadAction()
      if (!res.ok) {
        toast.error(res.message ?? "No se pudo marcar como leídas.")
      }
    })
  }

  // Reset state al cerrar — el server puede haber cambiado items entre
  // mount y close (el Owner navegó a otra pantalla, etc.).
  // Como los datos vienen de RSC, basta con router.refresh() al cerrar.
  const handleOpenChange = (next: boolean) => {
    setOpen(next)
    if (!next) {
      // Reconcilia en background: si marcamos varias, el server ya
      // tiene la verdad. router.refresh() hace que el server-rerender
      // del header (que es server component) vuelva a llamar
      // listNotificationsAction con la realidad.
      router.refresh()
    }
  }

  const items = optimisticState.items
  const unreadCount = optimisticState.unreadCount

  return (
    <DropdownMenu open={open} onOpenChange={handleOpenChange}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Notificaciones${unreadCount > 0 ? ` (${unreadCount} sin leer)` : ""}`}
          className="relative text-muted-foreground hover:text-foreground"
        >
          <Bell className="h-4 w-4" />
          {unreadCount > 0 ? (
            <span
              className={cn(
                "absolute right-1 top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--brand-primary)] px-1 text-[10px] font-medium text-[var(--brand-on-primary)]",
                unreadCount > 9 ? "px-1.5" : "",
              )}
              aria-hidden
            >
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          ) : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-[min(92vw,380px)] rounded-md border border-border bg-popover p-0"
      >
        <div className="flex items-center justify-between px-3 py-2">
          <span className="text-sm font-medium">Notificaciones</span>
          {unreadCount > 0 ? (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Check className="h-3 w-3" />
              Marcar todas
            </button>
          ) : null}
        </div>
        <DropdownMenuSeparator className="my-0" />

        {items.length === 0 ? (
          <div className="px-3 py-8 text-center text-sm text-muted-foreground">
            Aún no tienes notificaciones.
          </div>
        ) : (
          <ul className="max-h-[60vh] overflow-y-auto py-1">
            {items.map((item) => {
              const isUnread = !item.read_at
              const waLink =
                isAppointmentCreated(item) && ownerWhatsapp
                  ? buildWhatsappLink(
                      ownerWhatsapp,
                      formatAppointmentMessage({
                        ...getAppointmentMetadata(item),
                        businessName,
                        // fechaHoraTexto ya viene formateado desde el body
                        fechaHoraTexto:
                          (item.metadata as Record<string, unknown>)
                            ?.fechaHoraTexto as string ??
                          item.body ??
                          "",
                        precioTexto: null,
                        notas: null,
                      }),
                    )
                  : null
              return (
                <li
                  key={item.id}
                  className={cn(
                    "relative flex flex-col gap-1 px-3 py-2.5",
                    isUnread ? "bg-surface-container-low/60" : "bg-transparent",
                    "border-b border-border/50 last:border-b-0",
                  )}
                >
                  {isUnread ? (
                    <span
                      className="absolute left-1 top-3 h-1.5 w-1.5 rounded-full bg-[var(--brand-primary)]"
                      aria-hidden
                    />
                  ) : null}
                  <div className="flex items-start justify-between gap-2 pl-2">
                    <div className="min-w-0 flex-1">
                      <p
                        className={cn(
                          "truncate text-sm",
                          isUnread
                            ? "font-medium text-foreground"
                            : "text-foreground/90",
                        )}
                      >
                        {item.title}
                      </p>
                      {item.body ? (
                        <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                          {item.body}
                        </p>
                      ) : null}
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {timeAgo(item.created_at)}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pl-2 pt-1">
                    {waLink ? (
                      <a
                        href={waLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => handleMarkRead(item.id, true)}
                        className="inline-flex items-center gap-1 rounded-md bg-[#25D366] px-2 py-1 text-xs font-medium text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <MessageCircle className="h-3 w-3" />
                        Enviar por WhatsApp
                      </a>
                    ) : null}
                    {item.link ? (
                      <Link
                        href={item.link}
                        onClick={() => {
                          handleMarkRead(item.id, false)
                          setOpen(false)
                        }}
                        className="inline-flex items-center rounded-md border border-border bg-card px-2 py-1 text-xs text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        Ver detalle
                      </Link>
                    ) : null}
                    {isUnread ? (
                      <button
                        type="button"
                        onClick={() => handleMarkRead(item.id, false)}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <Check className="h-3 w-3" />
                        Marcar leída
                      </button>
                    ) : null}
                  </div>
                </li>
              )
            })}
          </ul>
        )}

        {items.length > 0 ? (
          <>
            <DropdownMenuSeparator className="my-0" />
            <div className="px-2 py-1.5">
              <Link
                href="/calendar"
                onClick={() => setOpen(false)}
                className="block rounded-md px-2 py-1.5 text-center text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Ver calendario
              </Link>
            </div>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
