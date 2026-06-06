-- 023_soft_delete.sql
-- ============================================================================
-- Soft delete para `clientes` y `facturas`.
--
-- Por qué:
--   * Antes, "borrar" un cliente con facturas estaba bloqueado por UX (el
--     dialog mostraba los conteos de facturas/citas y desactivaba el botón).
--     Eso obligaba al usuario a borrar o reasignar facturas manualmente,
--     algo tedioso y propenso a errores.
--   * Las FK en `facturas.cliente_id` y `citas.cliente_id` ya son
--     `ON DELETE SET NULL` (003_facturas.sql:25 y schema.sql:49), así que
--     un hard delete "funcionaría", pero borra el historial de auditoría.
--   * Para `facturas`, hard delete dispara `trg_flineas_stock_del` (revierte
--     stock) y pone en NULL `finanzas.factura_id` (deja el ingreso huérfano),
--     perdiendo la trazabilidad contable.
--
-- Esta migración añade `deleted_at timestamptz` a ambas tablas para que:
--   1. La UI pueda "archivar" sin perder el historial.
--   2. Las FK sigan siendo válidas (la fila existe, solo con deleted_at).
--   3. Se pueda restaurar desde la UI si el usuario se equivocó.
--   4. Las list queries filtren por `deleted_at IS NULL` por defecto.
--
-- Las RLS policies NO cambian: el filtrado se hace en el query, no en la
-- política. Los índices parciales aceleran la consulta del caso normal.
-- ============================================================================

ALTER TABLE clientes
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz NULL;

ALTER TABLE facturas
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz NULL;

COMMENT ON COLUMN clientes.deleted_at IS
  'Soft delete. Si está NULL, el cliente está activo. Si tiene timestamp, '
  'está archivado y se oculta de las listas por defecto.';

COMMENT ON COLUMN facturas.deleted_at IS
  'Soft delete. Si está NULL, la factura está activa. Si tiene timestamp, '
  'está archivada y se oculta de las listas y del resumen por defecto.';

-- Índices parciales: solo indexamos las filas activas (caso normal).
-- El planner los prefiere cuando filtramos por `deleted_at IS NULL`,
-- que es lo que hacen todas las list queries.
CREATE INDEX IF NOT EXISTS idx_clientes_tenant_active
  ON clientes(tenant_id, nombre)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_facturas_tenant_active
  ON facturas(tenant_id, fecha_emision DESC)
  WHERE deleted_at IS NULL;

-- Índices no-parciales para soportar "mostrar archivados" ordenado.
CREATE INDEX IF NOT EXISTS idx_clientes_tenant_deleted_at
  ON clientes(tenant_id, deleted_at DESC);

CREATE INDEX IF NOT EXISTS idx_facturas_tenant_deleted_at
  ON facturas(tenant_id, deleted_at DESC);
