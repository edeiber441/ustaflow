"use client"

import { Download } from "lucide-react"
import { Button } from "@/components/ui/button"

interface ExportAllButtonProps {
  className?: string
  variant?: "default" | "outline" | "secondary" | "ghost"
  size?: "default" | "sm" | "lg" | "icon"
}

export function ExportAllButton({
  className,
  variant = "outline",
  size = "sm",
}: ExportAllButtonProps) {
  return (
    <Button
      asChild
      variant={variant}
      size={size}
      className={className}
    >
      <a href="/api/export/all" download>
        <Download className="mr-2 h-4 w-4" />
        Exportar todo (XLSX)
      </a>
    </Button>
  )
}
