-- =============================================================================
-- UstaFlow — Migración 017: user_id nullable en tablas multi-tenant
-- =============================================================================
-- OBJETIVO:
--   Permitir insertar `clientes` (y por consistencia `citas` / `finanzas`)
--   sin un `user_id` cuando la fila se crea desde un contexto sin auth:
--
--     * Booking público (`/reservar/[token]`): el visitante NO está logueado
--       pero el server action usa `createAdminClient` (service role) para
--       saltar RLS y crear la cita a nombre del tenant. Sin auth.uid(), el
--       INSERT fallaba con:
--         "null value in column "user_id" of relation "clientes"
--          violates not-null constraint"
--
--   A partir de la migración 005, `tenant_id` es la fuente de verdad para
--   multi-tenancy. `user_id` se conserva como FK opcional (relación
--   histórica con `auth.users`) para clientes internos creados por el
--   Owner/Worker desde el dashboard, pero NO debe ser obligatorio.
--
--   1. Quitar NOT NULL de `clientes.user_id`, `citas.user_id`,
--      `finanzas.user_id`. Las FK a `auth.users` se mantienen.
--   2. Idempotente.
-- =============================================================================

do $$
begin
  -- clientes.user_id
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'clientes'
      and column_name = 'user_id' and is_nullable = 'NO'
  ) then
    alter table public.clientes alter column user_id drop not null;
  end if;

  -- citas.user_id
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'citas'
      and column_name = 'user_id' and is_nullable = 'NO'
  ) then
    alter table public.citas alter column user_id drop not null;
  end if;

  -- finanzas.user_id
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'finanzas'
      and column_name = 'user_id' and is_nullable = 'NO'
  ) then
    alter table public.finanzas alter column user_id drop not null;
  end if;
end $$;

-- =============================================================================
-- FIN migración 017
-- =============================================================================
