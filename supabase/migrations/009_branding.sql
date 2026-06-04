-- =============================================================================
-- UstaFlow — Migración 009: Branding del negocio + identidad del dueño
-- =============================================================================
-- OBJETIVO:
--   1. Añadir `tenants.logo_url`, `tenants.brand_color`, `tenants.owner_display_name`
--      para personalizar la experiencia (logo + color de marca + nombre
--      a mostrar al saludar al dueño).
--   2. Crear bucket de Storage `branding` para alojar logos (público en lectura,
--      escritura sólo owner del tenant).
--   3. Actualizar `get_business_by_booking_token` para devolver los nuevos
--      campos al formulario público de reservas.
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
      and column_name = 'logo_url'
  ) then
    alter table public.tenants
      add column logo_url text;
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'tenants'
      and column_name = 'brand_color'
  ) then
    alter table public.tenants
      add column brand_color text
        check (brand_color is null or brand_color in
          ('default','azul','rosa','verde','cyan','morado','rojo'));
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'tenants'
      and column_name = 'owner_display_name'
  ) then
    alter table public.tenants
      add column owner_display_name text;
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 2. STORAGE BUCKET `branding`
-- ----------------------------------------------------------------------------
-- Lectura pública (los logos se ven en /reservar/[token] sin auth).
-- Escritura / update / delete: solo owners del tenant que subió el logo.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'branding',
  'branding',
  true,
  2097152,  -- 2 MB
  array['image/png','image/jpeg','image/webp','image/svg+xml']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Helper: ¿es owner del tenant dueo del objeto?
-- path formato: tenants/<tenant_id>/<archivo>
create or replace function public.auth_is_tenant_owner_of(p_object_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select case
    when public.auth_is_superadmin() then true
    when public.auth_role() = 'owner' and p_object_name like 'tenants/' || public.auth_tenant_id()::text || '/%' then true
    else false
  end;
$$;

-- 2.1 Lectura pública
drop policy if exists branding_public_read on storage.objects;
create policy branding_public_read on storage.objects
  for select using (bucket_id = 'branding');

-- 2.2 Escritura: solo owners del tenant correspondiente al path
drop policy if exists branding_owner_insert on storage.objects;
create policy branding_owner_insert on storage.objects
  for insert with check (
    bucket_id = 'branding'
    and public.auth_is_tenant_owner_of(name)
  );

drop policy if exists branding_owner_update on storage.objects;
create policy branding_owner_update on storage.objects
  for update using (
    bucket_id = 'branding'
    and public.auth_is_tenant_owner_of(name)
  )
  with check (
    bucket_id = 'branding'
    and public.auth_is_tenant_owner_of(name)
  );

drop policy if exists branding_owner_delete on storage.objects;
create policy branding_owner_delete on storage.objects
  for delete using (
    bucket_id = 'branding'
    and public.auth_is_tenant_owner_of(name)
  );

-- ----------------------------------------------------------------------------
-- 3. RLS: `tenants` UPDATE — el owner puede modificar sus columnas de branding
-- ----------------------------------------------------------------------------
-- La policy `tenants_update` ya permite update a owner_id = auth.uid() para
-- todas las columnas. Como la validación va por RLS y la policy ya cubre
-- los campos nuevos, NO creamos policy nueva. Sólo documentamos.

-- ----------------------------------------------------------------------------
-- 4. FUNCIÓN PÚBLICA DE BOOKING: devolver también el branding
-- ----------------------------------------------------------------------------
drop function if exists public.get_business_by_booking_token(uuid);

create or replace function public.get_business_by_booking_token(p_token uuid)
returns table (
  tenant_id uuid,
  business_name text,
  allow_double_booking boolean,
  is_active boolean,
  membership_end_date date,
  logo_url text,
  brand_color text,
  owner_display_name text
)
language sql security definer set search_path = public stable as $$
  select id, business_name, allow_double_booking, is_active, membership_end_date,
         logo_url, brand_color, owner_display_name
  from public.tenants
  where public_booking_token = p_token
  limit 1;
$$;

grant execute on function public.get_business_by_booking_token(uuid)
  to anon, authenticated;

-- =============================================================================
-- FIN migración 009
-- =============================================================================
