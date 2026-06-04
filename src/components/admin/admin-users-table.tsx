"use client"

import { useMemo, useState } from "react"
import {
  Plus,
  Settings2,
  ShieldCheck,
  User as UserIcon,
  UserCog,
  Users,
  Search,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { CreateUserDialog } from "@/components/admin/create-user-dialog"
import { ManageMembershipDialog } from "@/components/admin/manage-membership-dialog"
import { DeleteUserDialog } from "@/components/admin/delete-user-dialog"
import { BookingLinkDialog } from "@/components/admin/booking-link-dialog"
import { EditUserDialog } from "@/components/admin/edit-user-dialog"
import { ResetPasswordDialog } from "@/components/admin/reset-password-dialog"
import { membershipStatus } from "@/lib/auth/membership"
import type { AdminUser } from "@/app/(dashboard)/admin/actions"

interface AdminUsersTableProps {
  users: AdminUser[]
  currentUserId: string
}

const statusVariant: Record<
  ReturnType<typeof membershipStatus>,
  "default" | "secondary" | "destructive" | "outline"
> = {
  active: "default",
  lifetime: "default",
  expired: "destructive",
  suspended: "destructive",
}

const statusLabel: Record<ReturnType<typeof membershipStatus>, string> = {
  active: "Activa",
  lifetime: "Vitalicia",
  expired: "Vencida",
  suspended: "Suspendida",
}

function formatDate(iso: string | null): string {
  if (!iso) return "—"
  return new Date(iso + (iso.length === 10 ? "T00:00:00" : "")).toLocaleDateString("es-ES", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  })
}

function formatDateTime(iso: string | null): string {
  if (!iso) return "—"
  return new Date(iso).toLocaleString("es-ES", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

export function AdminUsersTable({ users, currentUserId }: AdminUsersTableProps) {
  const [open, setOpen] = useState(false)
  const [membershipTarget, setMembershipTarget] = useState<AdminUser | null>(null)
  const [query, setQuery] = useState("")

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return users
    return users.filter((u) =>
      [u.email, u.businessName, u.membershipPeriod, u.notes]
        .filter(Boolean)
        .some((f) => (f as string).toLowerCase().includes(q))
    )
  }, [users, query])

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por email, negocio…"
            className="pl-9"
          />
        </div>
        <Button type="button" onClick={() => setOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Crear cliente
        </Button>
      </div>

      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Email</TableHead>
              <TableHead className="hidden sm:table-cell">Negocio</TableHead>
              <TableHead className="hidden md:table-cell">Rol</TableHead>
              <TableHead>Membresía</TableHead>
              <TableHead className="hidden lg:table-cell">Último acceso</TableHead>
              <TableHead className="w-28 text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableEmpty colSpan={6}>
                <div className="flex flex-col items-center gap-2 py-6 text-center">
                  <Users className="h-8 w-8 text-muted-foreground/60" />
                  <p className="text-sm font-medium">
                    {users.length === 0
                      ? "Aún no hay clientes"
                      : "Ningún usuario coincide con tu búsqueda"}
                  </p>
                </div>
              </TableEmpty>
            ) : (
              filtered.map((u) => {
                const status = membershipStatus({
                  is_active: u.isActive,
                  membership_end_date: u.membershipEndDate,
                  membership_start_date: u.membershipStartDate ?? new Date().toISOString().slice(0, 10),
                })
                const isMe = u.id === currentUserId
                return (
                  <TableRow key={u.id}>
                    <TableCell className="font-medium">
                      <div className="flex flex-col gap-0.5">
                        <span className="flex items-center gap-2">
                          {u.email}
                          {isMe ? (
                            <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                              TÚ
                            </span>
                          ) : null}
                        </span>
                        {u.businessName ? (
                          <span className="text-xs text-muted-foreground sm:hidden">
                            {u.businessName}
                          </span>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell text-muted-foreground">
                      {u.businessName || "—"}
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      {u.isAdmin ? (
                        <Badge variant="default" className="gap-1">
                          <ShieldCheck className="h-3 w-3" />
                          Admin
                        </Badge>
                      ) : u.role === "worker" ? (
                        <Badge variant="outline" className="gap-1">
                          <UserIcon className="h-3 w-3" />
                          Worker
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="gap-1">
                          <UserCog className="h-3 w-3" />
                          Owner
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-0.5">
                        <Badge variant={statusVariant[status]} className="w-fit">
                          {statusLabel[status]}
                        </Badge>
                        <span className="text-xs text-muted-foreground">
                          {u.membershipPeriod ?? "—"}
                          {u.membershipEndDate ? ` · ${formatDate(u.membershipEndDate)}` : u.membershipPeriod === "Vitalicio" ? " · sin vencimiento" : ""}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="hidden lg:table-cell text-muted-foreground">
                      {formatDateTime(u.lastSignInAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <BookingLinkDialog user={u} />
                        <EditUserDialog user={u} />
                        <ResetPasswordDialog user={u} />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          aria-label={`Gestionar membresía de ${u.email}`}
                          onClick={() => setMembershipTarget(u)}
                        >
                          <Settings2 className="h-4 w-4" />
                        </Button>
                        <DeleteUserDialog
                          id={u.id}
                          email={u.email}
                          disabled={isMe}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      <CreateUserDialog open={open} onOpenChange={setOpen} />
      {membershipTarget ? (
        <ManageMembershipDialog
          open={Boolean(membershipTarget)}
          onOpenChange={(o) => !o && setMembershipTarget(null)}
          user={membershipTarget}
          onUpdated={() => {
            // El page se re-renderiza solo por revalidatePath
            setMembershipTarget(null)
          }}
        />
      ) : null}
    </div>
  )
}
