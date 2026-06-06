-- =============================================================================
-- UstaFlow — Migración 016: DIAN real (OpenAPI Alegra e-Provider) + lazy bind
-- =============================================================================
-- OBJETIVO:
--   Habilitar la integración REAL con el e-Provider de Alegra, cuyo payload
--   requiere muchos más campos de los que la migración 011 almacenaba. Los
--   nuevos campos siguen las tablas oficiales de la DIAN:
--     * Tipos de identificación:    11=RC, 12=TI, 13=CC, 21=CE, 22=PA,
--                                  31=NIT, 41=PP, 42=PEP, 47=NIT otro país,
--                                  48=Documento Extranjero, 50=NIT persona
--                                  natural, 91=NUIP.
--     * Formas de pago:            1=Contado, 2=Crédito.
--     * Códigos de tributo:        01=IVA, 04=INC, 06=IC, 07=ICL, 22=Bebidas,
--                                  etc. (ver src/lib/dian/codes.ts).
--     * Unidades de medida:        94=Unidad, KGM=Kilogramo, LTR=Litro, MTR=…
--
--   1. `clientes`  — campos DIAN del ADQUIRIENTE:
--        - dv                (texto 1 dígito 0-9; obligatorio si doc_type=NIT/31)
--        - regime_code       (O-13 / O-15 / O-23 / O-47 / R-99-PN)
--        - tax_code          (01=IVA / 04=INC / ZA=IVAeINC / ZZ=No aplica)
--        - postal_code       (6 caracteres alfanuméricos, opcional)
--        - country_code      (default 'CO'; código DIAN del país)
--        - department_code   (2 caracteres; código DIAN del departamento CO)
--
--   2. `factura_lineas` — campos DIAN por línea:
--        - unit_code         (default '94'=Unidad)
--        - tax_code          (default '01'=IVA)
--        - tax_percentage    (default 0, ej. 19 para IVA 19%)
--        - discount_pct      (default 0, ej. 10 para 10% de descuento)
--
--   3. `tenants` — cache de la empresa Alegra:
--        - alegra_company_id (id devuelto por GET /selfcompany; se rellena
--                             perezosamente en el primer emit, evitando pedirlo
--                             cada vez y no necesitando otro paso manual de
--                             "vincular empresa").
--
--   4. Idempotente. Se puede re-ejecutar sin error.
-- =============================================================================

-- ----------------------------------------------------------------------------
-- 1. CLIENTES: nuevos campos DIAN
-- ----------------------------------------------------------------------------
do $$
begin
  -- dv: dígito de verificación del NIT (obligatorio si doc_type='NIT')
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'clientes'
      and column_name = 'dv'
  ) then
    alter table public.clientes
      add column dv text
        check (dv is null or dv ~ '^[0-9]$');
  end if;

  -- regime_code: O-13 / O-15 / O-23 / O-47 / R-99-PN (múltiples con ';')
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'clientes'
      and column_name = 'regime_code'
  ) then
    alter table public.clientes
      add column regime_code text
        check (regime_code is null or regime_code ~ '^(O-(13|15|23|47|48|49)|R-99-PN)(;(O-(13|15|23|47|48|49)|R-99-PN))*$');
  end if;

  -- tax_code: 01 / 04 / ZA / ZZ (default 'ZZ' = No aplica)
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'clientes'
      and column_name = 'tax_code'
  ) then
    alter table public.clientes
      add column tax_code text not null default 'ZZ'
        check (tax_code in ('01','04','ZA','ZZ'));
  end if;

  -- postal_code: 6 caracteres alfanuméricos (opcional)
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'clientes'
      and column_name = 'postal_code'
  ) then
    alter table public.clientes
      add column postal_code text
        check (postal_code is null or postal_code ~ '^[a-zA-Z0-9]{6}$');
  end if;

  -- country_code: default 'CO' (código DIAN del país)
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'clientes'
      and column_name = 'country_code'
  ) then
    alter table public.clientes
      add column country_code text not null default 'CO';
  end if;

  -- department_code: 2 caracteres (código DIAN del departamento CO)
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'clientes'
      and column_name = 'department_code'
  ) then
    alter table public.clientes
      add column department_code text
        check (department_code is null or department_code ~ '^[A-Z0-9]{1,2}$');
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 2. FACTURA_LINEAS: campos DIAN por línea
-- ----------------------------------------------------------------------------
do $$
begin
  -- unit_code: default '94' = Unidad (códigos DIAN de unidades de medida)
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'factura_lineas'
      and column_name = 'unit_code'
  ) then
    alter table public.factura_lineas
      add column unit_code text not null default '94';
  end if;

  -- tax_code: default '01' = IVA (códigos DIAN de tributos)
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'factura_lineas'
      and column_name = 'tax_code'
  ) then
    alter table public.factura_lineas
      add column tax_code text not null default '01';
  end if;

  -- tax_percentage: default 0 (ej. 19 = IVA 19%, 5 = IVA 5%, 8 = IVA 8%)
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'factura_lineas'
      and column_name = 'tax_percentage'
  ) then
    alter table public.factura_lineas
      add column tax_percentage numeric(5,2) not null default 0
        check (tax_percentage >= 0 and tax_percentage <= 100);
  end if;

  -- discount_pct: default 0 (porcentaje de descuento sobre la base gravable)
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'factura_lineas'
      and column_name = 'discount_pct'
  ) then
    alter table public.factura_lineas
      add column discount_pct numeric(5,2) not null default 0
        check (discount_pct >= 0 and discount_pct <= 100);
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 3. TENANTS: cache de alegra_company_id (lazy bind)
-- ----------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'tenants'
      and column_name = 'alegra_company_id'
  ) then
    alter table public.tenants
      add column alegra_company_id text;
  end if;
end $$;

-- Índice opcional para filtrar tenants que aún no han vinculado Alegra
create index if not exists idx_tenants_alegra_company
  on public.tenants(alegra_company_id)
  where alegra_company_id is not null;

-- =============================================================================
-- FIN migración 016
-- =============================================================================
