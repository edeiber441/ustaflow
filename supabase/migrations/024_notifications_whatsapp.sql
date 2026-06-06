-- 024_notifications_whatsapp.sql
-- ============================================================================
-- Notificaciones in-app + WhatsApp manual (deep link wa.me).
--
-- Por qué:
--   * Cuando un cliente agenda una cita por el link público, el Owner
--     necesita enterarse. La opción "manual / gratis" (sin Twilio) es
--     abrir WhatsApp con un mensaje pre-escrito desde una campanita en el
--     panel.
--   * La campanita necesita una fuente de datos: tabla `notificaciones`
--     tenant-scoped con RLS.
--   * El número del Owner vive en `tenants.whatsapp_number`.
--
-- Esta migración:
--   1. Añade `tenants.whatsapp_number` (text, nullable, validado en app).
--   2. Crea la tabla `notificaciones` con RLS.
--   3. Crea índices para la query del dropdown (no leídas, recientes).
-- ============================================================================

ALTER TABLE tenants
  ADD COLUMN IF NOT EXISTS whatsapp_number text NULL;

COMMENT ON COLUMN tenants.whatsapp_number IS
  'Número de WhatsApp del Owner en formato internacional SIN "+" ni espacios '
  '(ej: 573001234567 para Colombia). Se usa para abrir wa.me/{numero}?text=... '
  'cuando el Owner hace tap en una notificación.';

CREATE TABLE IF NOT EXISTS notificaciones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  /** Categoría: 'appointment_created' | 'appointment_canceled' | 'manual' | etc. */
  type text NOT NULL,
  /** Título corto (1 línea) que se muestra en el dropdown. */
  title text NOT NULL,
  /** Cuerpo (1-2 líneas) con los detalles. */
  body text,
  /** URL interna de la app a la que lleva "Ver detalle". */
  link text,
  /** Datos extra en JSON (e.g. { citaId, clienteTelefono }) para construir el wa.me. */
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  /** NULL = no leída; con timestamp = leída. */
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notificaciones_tenant_unread_recent
  ON public.notificaciones(tenant_id, created_at DESC)
  WHERE read_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_notificaciones_tenant_all_recent
  ON public.notificaciones(tenant_id, created_at DESC);

ALTER TABLE public.notificaciones ENABLE ROW LEVEL SECURITY;

-- SELECT: usuarios autenticados del tenant pueden leer sus notificaciones.
-- (No hay UPDATE/INSERT/DELETE desde el cliente: solo server actions.)
DROP POLICY IF EXISTS notificaciones_select_own_tenant ON public.notificaciones;
CREATE POLICY notificaciones_select_own_tenant
  ON public.notificaciones
  FOR SELECT
  USING (tenant_id = public.auth_tenant_id());
