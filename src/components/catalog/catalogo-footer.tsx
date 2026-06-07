import { MessageCircle } from "lucide-react"

interface CatalogoFooterProps {
  businessName: string
  /** Dígitos del WhatsApp del Owner (sin "+"). Si es null, ocultamos
   *  el link wa.me y dejamos sólo el texto genérico. */
  whatsappDigits: string | null
}

/**
 * Footer del catálogo público.
 *
 * Patrón Stitch "Mateo y princesa": nombre del negocio + link wa.me +
 * copyright. El link abre `https://wa.me/{n}` SIN texto pre-armado — el
 * footer es un "escríbenos" genérico, NO un pedido específico.
 */
export function CatalogoFooter({
  businessName,
  whatsappDigits,
}: CatalogoFooterProps) {
  const waHref = whatsappDigits
    ? `https://wa.me/${whatsappDigits}`
    : null
  const year = new Date().getFullYear()

  return (
    <footer className="mt-auto flex w-full flex-col items-center gap-3 border-t border-border bg-muted/40 px-4 py-8 text-center sm:px-6 md:px-12">
      <p className="font-headline-md text-headline-md font-bold text-foreground">
        {businessName}
      </p>
      {waHref ? (
        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 font-body-md text-body-md text-muted-foreground transition-colors hover:text-brand-primary hover:underline hover:decoration-brand-primary"
        >
          <MessageCircle
            className="h-5 w-5"
            style={{ color: "#25D366" }}
            aria-hidden
          />
          ¿No encuentras lo que buscas? Escríbenos por WhatsApp
        </a>
      ) : (
        <p className="font-body-md text-body-md text-muted-foreground">
          ¿No encuentras lo que buscas? Contáctanos directamente.
        </p>
      )}
      <p className="mt-2 font-body-md text-body-md text-muted-foreground">
        © {year} {businessName}. Todos los derechos reservados.
      </p>
    </footer>
  )
}
