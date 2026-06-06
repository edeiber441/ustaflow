-- =============================================================================
-- UstaFlow — Migración 019: Rango de numeración de Factus
-- =============================================================================
-- MOTIVACIÓN:
--   El endpoint POST /v2/bills/validate de Factus EXIGE `numbering_range_id`
--   (el rango de numeración asociado a la Resolución DIAN del emisor). Este
--   valor es propio de cada negocio y se obtiene desde el panel de Factus o
--   con GET /v2/numbering-ranges. Lo guardamos por tenant para poder emitir.
--
-- CAMBIO EN `tenants`:
--   - AGREGAR factus_numbering_range_id (integer, nullable). null = aún no
--     configurado → la emisión devolverá un error accionable.
--
-- IDEMPOTENTE: re-ejecutable. El `IF NOT EXISTS` lo garantiza.
-- =============================================================================

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'tenants'
      and column_name = 'factus_numbering_range_id'
  ) then
    alter table public.tenants
      add column factus_numbering_range_id integer;
  end if;
end $$;

-- =============================================================================
-- FIN migración 019
-- =============================================================================
