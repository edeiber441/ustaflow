-- =============================================================================
-- UstaFlow — Migración 022: Documento del dueño del tenant (factura)
-- =============================================================================
-- OBJETIVO:
--   Permitir que las facturas muestren el documento de identidad (CC, CE,
--   NIT, etc.) del representante legal / dueño del negocio cuando el
--   tenant NO tiene un NIT propio configurado. Esto es importante para:
--
--     - Pequeños negocios / personas naturales que facturan a nombre propio
--       (muchos regímenes tributarios en LATAM no exigen NIT de la persona).
--     - Mostrar información fiscal REAL en la factura impresa/descargada,
--       no la NIT del sandbox de Factus.
--
--   Los campos son OPCIONALES:
--     - Si el tenant tiene `nit` configurado, ese se sigue usando.
--     - Si no tiene `nit` pero sí tiene `owner_document_type` + número,
--       se muestra el documento del dueño.
--     - Si ninguno está configurado, la factura muestra "Nit / Identificación:
--       pendiente" (comportamiento previo).
--
-- DISEÑO:
--   - `owner_document_type` y `owner_document_number` son ambos NULL por
--     defecto, no rompen datos existentes.
--   - Idempotente: usa IF NOT EXISTS / information_schema checks.
-- =============================================================================

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'tenants'
      and column_name = 'owner_document_type'
  ) then
    alter table public.tenants
      add column owner_document_type text
        check (owner_document_type is null or owner_document_type in
          ('CC','NIT','CE','TI','PP','RC','DE'));
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'tenants'
      and column_name = 'owner_document_number'
  ) then
    alter table public.tenants
      add column owner_document_number text;
  end if;
end $$;

comment on column public.tenants.owner_document_type is
  'Tipo de documento del dueño / representante legal. Opcional: si la persona natural/jurídica no tiene NIT propio, se muestra este documento en la factura.';

comment on column public.tenants.owner_document_number is
  'Número del documento del dueño / representante legal. Opcional.';

-- =============================================================================
-- FIN migración 022
-- =============================================================================
