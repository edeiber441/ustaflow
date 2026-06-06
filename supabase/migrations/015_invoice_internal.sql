-- =============================================================================
-- UstaFlow — Migración 015: Factura "interna" (no se envía a la DIAN)
-- =============================================================================
-- OBJETIVO:
--   Añadir `facturas.dian_excluded boolean not null default false` para que
--   el Owner pueda marcar una factura como "uso interno del negocio" y
--   evitar que aparezca como candidata a emitirse a la DIAN.
--   - Por defecto false (no afecta a facturas existentes).
--   - Idempotente.
-- =============================================================================

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'facturas'
      and column_name = 'dian_excluded'
  ) then
    alter table public.facturas
      add column dian_excluded boolean not null default false;
  end if;
end $$;

-- =============================================================================
-- FIN migración 015
-- =============================================================================
