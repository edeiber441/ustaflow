-- =============================================================================
-- UstaFlow — Migración 011: Campos obligatorios para facturación DIAN
-- =============================================================================
-- OBJETIVO:
--   1. Tabla `clientes`: añadir los datos de identificación y ubicación
--      requeridos para emitir una factura electrónica ante la DIAN:
--        - document_type   (CC, NIT, CE, TI, PP, RC, DE)
--        - document_number (número de identificación / NIT)
--        - address         (dirección fiscal)
--        - city            (ciudad / municipio)
--   2. Tabla `facturas`: añadir el estado y referencias del envío a la DIAN:
--        - dian_status     (no_enviada | enviada | rechazada) default no_enviada
--        - dian_cufe       (código único de la factura electrónica)
--        - dian_pdf_url    (URL del PDF legal devuelto por la DIAN)
--   3. Idempotente. Se puede re-ejecutar sin error.
--
-- IMPORTANTE:
--   Esta migración SOLO prepara el esquema. NO crea la Server Action ni la
--   integración con el proveedor de facturación. Eso se implementará después.
-- =============================================================================

-- ----------------------------------------------------------------------------
-- 1. CLIENTES: datos de identificación
-- ----------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'clientes'
      and column_name = 'document_type'
  ) then
    alter table public.clientes
      add column document_type text
        check (document_type is null or document_type in
          ('CC','NIT','CE','TI','PP','RC','DE'));
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'clientes'
      and column_name = 'document_number'
  ) then
    alter table public.clientes
      add column document_number text;
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'clientes'
      and column_name = 'address'
  ) then
    alter table public.clientes
      add column address text;
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'clientes'
      and column_name = 'city'
  ) then
    alter table public.clientes
      add column city text;
  end if;
end $$;

-- Índices de búsqueda
create index if not exists idx_clientes_document
  on public.clientes(tenant_id, document_type, document_number)
  where document_number is not null;

-- ----------------------------------------------------------------------------
-- 2. FACTURAS: estado y referencias DIAN
-- ----------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'facturas'
      and column_name = 'dian_status'
  ) then
    alter table public.facturas
      add column dian_status text not null default 'no_enviada'
        check (dian_status in ('no_enviada','enviada','rechazada'));
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'facturas'
      and column_name = 'dian_cufe'
  ) then
    alter table public.facturas
      add column dian_cufe text;
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'facturas'
      and column_name = 'dian_pdf_url'
  ) then
    alter table public.facturas
      add column dian_pdf_url text;
  end if;
end $$;

-- Índice para filtrar las facturas pendientes de enviar a la DIAN
create index if not exists idx_facturas_dian_status
  on public.facturas(tenant_id, dian_status)
  where dian_status = 'no_enviada';

-- =============================================================================
-- FIN migración 011
-- =============================================================================
