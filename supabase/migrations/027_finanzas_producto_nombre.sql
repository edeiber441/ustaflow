-- ============================================================================
-- 027: Snapshot del nombre de producto en `finanzas`
-- ============================================================================
-- Problema:
--   `finanzas.producto_id` tiene `ON DELETE SET NULL`. Cuando el Owner borra
--   un producto del inventario, el gasto queda con `producto_id = NULL` y
--   la UI ya no puede mostrar el nombre — el gasto se ve "huérfano" en
--   finanzas aunque siga siendo un movimiento financiero válido.
--
-- Solución:
--   Denormalizar el nombre del producto (`producto_nombre`) al momento de
--   crear/actualizar el gasto. La UI usa este snapshot como fallback
--   cuando el producto ya no existe. La columna FK sigue siendo la fuente
--   de verdad para los triggers de stock (que se mantienen en `producto_id`).
--
-- Backfill:
--   Llenamos las filas existentes con el nombre actual del producto (si
--   el FK sigue vivo) para que no haya gastos históricos sin nombre tras
--   la migración.
-- ============================================================================

ALTER TABLE public.finanzas
  ADD COLUMN IF NOT EXISTS producto_nombre text NULL;

COMMENT ON COLUMN public.finanzas.producto_nombre IS
  'Snapshot del nombre del producto al momento de registrar el gasto. '
  'Permite que el gasto siga mostrando el producto en la UI aunque el '
  'producto haya sido borrado del inventario (FK on delete set null). '
  'La fuente de verdad para stock sigue siendo `producto_id`.';

-- Backfill: copiar el nombre actual a las filas históricas que tengan FK
-- vivo y snapshot nulo. NO sobrescribimos snapshots manuales (es decir,
-- respetamos los NULL intencionales: gasto sin producto).
update public.finanzas f
   set producto_nombre = p.nombre
  from public.productos p
 where f.producto_id = p.id
   and f.producto_nombre is null
   and f.tipo = 'gasto';
