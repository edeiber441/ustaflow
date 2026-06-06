-- =============================================================================
-- UstaFlow — Migración 018: Pivot de proveedor tecnológico Alegra → Factus
-- =============================================================================
-- MOTIVACIÓN:
--   Alegra en Sandbox se mostró inestable (Regla 92, habilitación DIAN
--   intermitente, API key estática con problemas de rotación). Pivotamos a
--   Factus, que usa OAuth2 (renovación de tokens) en lugar de una API Key
--   estática. Este cambio aplica únicamente a la tabla `tenants`.
--
-- CAMBIOS EN `tenants`:
--   1. ELIMINAR: alegra_api_key, alegra_company_id (caché legacy).
--   2. AGREGAR  credenciales OAuth2 (texto, BYOK):
--        - factus_username
--        - factus_password
--        - factus_client_id
--        - factus_client_secret
--   3. AGREGAR  caché de tokens OAuth2 (para evitar pedir un token nuevo
--      en cada emit):
--        - factus_access_token
--        - factus_refresh_token
--        - factus_token_expires_at (timestamptz)
--
-- IDEMPOTENTE: se puede re-ejecutar sin error. Los `DROP COLUMN IF EXISTS`
-- y los `IF NOT EXISTS` lo garantizan.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. DROP de columnas legacy de Alegra
-- -----------------------------------------------------------------------------
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'tenants'
      and column_name = 'alegra_api_key'
  ) then
    alter table public.tenants drop column alegra_api_key;
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'tenants'
      and column_name = 'alegra_company_id'
  ) then
    alter table public.tenants drop column alegra_company_id;
  end if;

  if exists (
    select 1 from indexes
    where schemaname = 'public' and tablename = 'tenants'
      and indexname = 'idx_tenants_alegra_company'
  ) then
    drop index public.idx_tenants_alegra_company;
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 2. Credenciales OAuth2 (Factus) — siempre nullable
-- -----------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'tenants'
      and column_name = 'factus_username'
  ) then
    alter table public.tenants
      add column factus_username text;
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'tenants'
      and column_name = 'factus_password'
  ) then
    alter table public.tenants
      add column factus_password text;
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'tenants'
      and column_name = 'factus_client_id'
  ) then
    alter table public.tenants
      add column factus_client_id text;
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'tenants'
      and column_name = 'factus_client_secret'
  ) then
    alter table public.tenants
      add column factus_client_secret text;
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 3. Caché de tokens OAuth2 (Factus) — siempre nullable
-- -----------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'tenants'
      and column_name = 'factus_access_token'
  ) then
    alter table public.tenants
      add column factus_access_token text;
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'tenants'
      and column_name = 'factus_refresh_token'
  ) then
    alter table public.tenants
      add column factus_refresh_token text;
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'tenants'
      and column_name = 'factus_token_expires_at'
  ) then
    alter table public.tenants
      add column factus_token_expires_at timestamptz;
  end if;
end $$;

-- =============================================================================
-- FIN migración 018
-- =============================================================================
