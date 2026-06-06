-- =============================================================================
-- UstaFlow — Migración 012: Proveedor Tecnológico DIAN (Alegra) + datos
--                          fiscales del tenant
-- =============================================================================
-- OBJETIVO:
--   1. Habilitar el modelo "Trae tu propia llave" (BYOK) para integración con
--      el proveedor tecnológico de facturación electrónica (Alegra):
--        - tenants.alegra_api_key  (token de acceso del usuario, encriptable
--          a nivel de aplicación con pgcrypto en el futuro)
--   2. Añadir los datos fiscales del emisor (negocio) requeridos por la DIAN:
--        - tenants.nit  (NIT del negocio, sólo dígitos)
--        - tenants.dv   (Dígito de verificación del NIT, 0-9)
--   3. Backfill Sandbox: preconfigurar el/los tenant(s) existentes con los
--      valores de Sandbox de Alegra para evitar la "Regla 92" de la DIAN
--      (rechazo por datos fiscales inválidos o ya usados en pruebas):
--        - NIT = 900559088
--        - DV  = 2
--   4. Idempotente. Se puede re-ejecutar sin error.
-- =============================================================================

-- ----------------------------------------------------------------------------
-- 1. COLUMNAS NUEVAS EN `tenants`
-- ----------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'tenants'
      and column_name = 'alegra_api_key'
  ) then
    alter table public.tenants
      add column alegra_api_key text;
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'tenants'
      and column_name = 'nit'
  ) then
    alter table public.tenants
      add column nit text
        check (nit is null or nit ~ '^[0-9]+$');
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'tenants'
      and column_name = 'dv'
  ) then
    alter table public.tenants
      add column dv text
        check (dv is null or dv ~ '^[0-9]$');
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 2. ÍNDICES
-- ----------------------------------------------------------------------------
-- El NIT se busca ocasionalmente para validar duplicidad en Alegra.
-- No ponemos UNIQUE: el mismo NIT puede existir en más de un tenant (caso
-- de empresas con varias razones sociales o cuentas de prueba).
create index if not exists idx_tenants_nit on public.tenants(nit)
  where nit is not null;

-- ----------------------------------------------------------------------------
-- 3. BACKFILL SANDBOX: preconfigurar datos fiscales del Sandbox de Alegra
-- ----------------------------------------------------------------------------
-- Regla 92 DIAN: si el NIT/DV del emisor no coincide con el del proveedor
-- tecnológico, Alegra rechaza el documento. Para evitar este rechazo en
-- entorno de pruebas, fijamos los valores oficiales de Sandbox:
--   NIT 900559088  /  DV 2
-- (Estos son los datos fiscales "fantasma" que Alegra expone en su
--  entorno Sandbox para que cualquier integrador pueda emitir sin
--  necesitar Habilitación DIAN real.)
--
-- IMPORTANTE: este UPDATE sólo aplica a tenants que AÚN no tengan NIT
-- configurado (no pisa valores reales que el usuario haya diligenciado).
-- Si necesitas re-aplicarlo, ejecuta manualmente con WHERE explícito.
update public.tenants
   set nit = '900559088',
       dv  = '2'
 where nit is null
   or  nit = '';

-- =============================================================================
-- FIN migración 012
-- =============================================================================
