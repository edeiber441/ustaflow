import { HelpCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { SignOutButton } from "@/components/auth/sign-out-button"
import { MobileMenuTrigger } from "@/components/layout/mobile-nav-provider"
import { NotificationBellServer } from "@/components/notifications/notification-bell-server"
import { getCurrentUser } from "@/lib/supabase/user"
import { getGreetingName } from "@/lib/branding/greeting"
import { getBranding } from "@/lib/branding/server"

export async function Header() {
  const [user, greetingName, branding] = await Promise.all([
    getCurrentUser(),
    getGreetingName(),
    getBranding(),
  ])
  const email = user?.email ?? ""
  const initials = (greetingName || email.split("@")[0] || "U")
    .slice(0, 2)
    .toUpperCase()

  return (
    <header className="flex h-16 items-center justify-between gap-2 border-b border-border bg-card px-4 md:px-16">
      <div className="flex items-center gap-3 md:gap-4 text-sm text-muted-foreground min-w-0">
        <MobileMenuTrigger />
        {branding.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={branding.logoUrl}
            alt={branding.businessName ?? "Logo"}
            className="h-11 w-11 shrink-0 rounded-lg border border-border object-contain bg-surface-container-low"
          />
        ) : null}
        {branding.businessName ? (
          <span className="truncate text-base font-semibold text-foreground">
            {branding.businessName}
          </span>
        ) : (
          <span className="font-label-md text-muted-foreground">Panel</span>
        )}
      </div>

      <div className="flex items-center gap-2">
        <NotificationBellServer />
        <Button
          variant="ghost"
          size="icon"
          aria-label="Ayuda"
          className="text-muted-foreground hover:text-foreground"
        >
          <HelpCircle className="h-4 w-4" />
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="rounded-full"
              aria-label="Menú de usuario"
            >
              <Avatar className="h-8 w-8">
                <AvatarFallback className="bg-surface-container-high text-foreground text-xs font-medium">
                  {initials}
                </AvatarFallback>
              </Avatar>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56 rounded-md border border-border bg-popover">
            <DropdownMenuLabel className="flex flex-col gap-0.5">
              <span className="text-sm font-medium">
                {greetingName || "Sesión iniciada"}
              </span>
              {email ? (
                <span className="truncate text-xs font-normal text-muted-foreground">
                  {email}
                </span>
              ) : null}
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <a href="/settings">Configuración</a>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <SignOutButton />
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
