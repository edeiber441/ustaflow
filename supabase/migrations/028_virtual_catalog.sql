-- 028_virtual_catalog.sql
-- ============================================================================
-- Catálogo Virtual público con compra por WhatsApp.
--
-- Cambios:
--   1. `productos.imagen_url text NULL` — URL pública en Supabase Storage
--      bucket `productos/<tenantId>/<productId>.<ext>`. NULL = sin imagen.
--   2. `tenants.catalogo_publico boolean NOT NULL DEFAULT false` — el Owner
--      decide si su catálogo es visible en `/catalogo/{slug}`. OFF por
--      defecto (el catálogo NO es público hasta que el Owner lo habilite).
--   3. `tenants.catalogo_slug text UNIQUE` — slug URL-safe derivado del
--      `business_name` (auto-poblado por trigger; el Owner puede
--      personalizarlo más adelante). El catálogo se sirve en
--      `/catalogo/{slug}` para que la URL sea legible. La RPC también
--      acepta el `id` UUID por compatibilidad con links antiguos.
--   4. Storage bucket `productos` (public read, 5 MB máx, mime png/jpeg/
--      webp). El path incluye `tenantId` para que un tenant nunca pueda
--      pisar/leer imágenes de otro.
--   5. RPC `get_catalogo_public(p_lookup text)` — ejecutada por `anon`,
--      resuelve el tenant por `id` (UUID) O por `slug`, y devuelve
--      branding + lista de productos activos SOLO si el tenant tiene
--      `catalogo_publico = true` y la membresía vigente. Es la ÚNICA
--      forma que tiene la página pública de leer datos: el cliente
--      Supabase anónimo no tiene permisos directos sobre `tenants` ni
--      `productos`.
--
-- Notas de seguridad:
--   - La página `/catalogo/{slug}` no es autenticada. El slug se asume
--     "secreto con suficiente entropía" (negocios con nombre real no
--     común). Si el Owner quiere máxima opacidad, puede rotar el slug
--     desde /settings.
--   - El Owner puede revocar acceso en cualquier momento apagando el
--     toggle `catalogo_publico`. La RPC también chequea `is_active` y
--     `membership_end_date` por defensa en profundidad.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Columnas nuevas
-- ----------------------------------------------------------------------------

alter table public.productos
  add column if not exists imagen_url text null;

alter table public.tenants
  add column if not exists catalogo_publico boolean not null default false;

alter table public.tenants
  add column if not exists catalogo_slug text null;

create unique index if not exists tenants_catalogo_slug_uq
  on public.tenants (catalogo_slug)
  where catalogo_slug is not null;

comment on column public.productos.imagen_url is
  'URL pública de la imagen del producto (Supabase Storage bucket productos). NULL = sin imagen.';
comment on column public.tenants.catalogo_publico is
  'Catálogo público visible en /catalogo/{slug} sin autenticación. Default false.';
comment on column public.tenants.catalogo_slug is
  'Slug URL-safe derivado de business_name (auto-poblado). NULL hasta el primer save.';

-- ----------------------------------------------------------------------------
-- 1b. Slugify + auto-trigger
-- ----------------------------------------------------------------------------
-- Genera un slug URL-safe a partir de `business_name`:
--   - lowercase
--   - sin acentos (á→a, ñ→n, etc.)
--   - solo [a-z0-9-], el resto se reemplaza por '-'
--   - colapsa '-' repetidos, recorta '-' al borde
--   - máx 50 chars (cortando en el último '-' si lo hay)
--   - si queda vacío, fallback "tenant"
--
-- El trigger setea `catalogo_slug` automáticamente en INSERT y en UPDATE
-- SOLO si la columna está NULL. Así el Owner puede personalizar el slug
-- manualmente (futuro) sin que se lo pise el trigger.

create or replace function public.slugify_tenant_name(p_name text)
returns text
language plpgsql immutable as $$
declare
  v text;
begin
  v := lower(coalesce(p_name, ''));
  -- Quitar acentos. unaccent() requiere la extensión `unaccent`
  -- (declarada al final de esta migración). El fallback con
  -- translate() cubre el caso edge donde la extensión no esté
  -- habilitada. IMPORTANTE: ambos strings deben tener la misma
  -- longitud — un mismatch rompe el INSERT.
  begin
    v := unaccent(v);
  exception when undefined_function then
    v := translate(v,
      'áéíóúñü',
      'aeiounu');
  end;
  v := regexp_replace(v, '[^a-z0-9]+', '-', 'g');
  v := regexp_replace(v, '-{2,}', '-', 'g');
  v := trim(both '-' from v);
  if length(v) > 50 then
    v := substring(v from 1 for 50);
    v := regexp_replace(v, '-[^-]*$', '');
  end if;
  if v = '' or v is null then
    v := 'tenant';
  end if;
  return v;
end;
$$;

create or replace function public.tenants_set_catalogo_slug()
returns trigger
language plpgsql as $$
declare
  v_base text;
  v_candidate text;
  v_i int;
begin
  if new.catalogo_slug is not null and new.catalogo_slug <> '' then
    return new;
  end if;
  v_base := public.slugify_tenant_name(new.business_name);
  v_candidate := v_base;
  v_i := 2;
  -- Si hay colisión, sufijos -2, -3, ... (corta en 5 intentos; el Owner
  -- puede personalizar manualmente después).
  while exists (
    select 1 from public.tenants
    where catalogo_slug = v_candidate
      and id <> new.id
  ) and v_i <= 100 loop
    v_candidate := v_base || '-' || v_i::text;
    v_i := v_i + 1;
  end loop;
  new.catalogo_slug := v_candidate;
  return new;
end;
$$;

drop trigger if exists trg_tenants_set_catalogo_slug on public.tenants;
create trigger trg_tenants_set_catalogo_slug
  before insert or update of business_name, catalogo_slug
  on public.tenants
  for each row
  execute function public.tenants_set_catalogo_slug();

-- Backfill: para los tenants existentes que aún no tienen slug, poblar
-- desde business_name. Como el trigger es `update of business_name`,
-- basta con un UPDATE que mencione business_name (aunque el valor no
-- cambie) para que el trigger se dispare y llene el slug.
update public.tenants
  set business_name = business_name
  where catalogo_slug is null;

-- ----------------------------------------------------------------------------
-- 2. Bucket de Storage para imágenes de producto
-- ----------------------------------------------------------------------------
-- 5 MB es suficiente para fotos de productos (un PNG full-HD suele pesar
-- ~1-2 MB). Si necesitan más, lo subimos en una migración posterior.
-- Mimes: solo raster (no SVG — los SVG pueden contener JS y no los
-- saneamos). Esto reduce superficie de ataque en el catálogo público.

do $$
begin
  if not exists (select 1 from storage.buckets where id = 'productos') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values (
      'productos',
      'productos',
      true,                          -- lectura pública (URL directa funciona)
      5 * 1024 * 1024,               -- 5 MB
      array['image/png','image/jpeg','image/webp']
    );
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 3. RLS del bucket `productos`
-- ----------------------------------------------------------------------------
-- Patrón:
--   - Lectura pública: el catálogo es público, así que cualquiera (anon)
--     puede leer las imágenes vía URL pública del bucket.
--   - Escritura: solo usuarios autenticados del tenant pueden subir
--     archivos a `productos/<tenantId>/*`. Lo implementamos comparando
--     el `auth.uid()` contra el dueño del tenant (igual que RLS de
--     `productos` / `tenants`).
--
-- No usamos service_role aquí: el upload se hace desde el cliente con
-- la sesión del Owner, así que RLS normal aplica. El server action
-- Sube el archivo usando el cliente autenticado del usuario.

drop policy if exists "productos_storage_select_public" on storage.objects;
create policy "productos_storage_select_public"
  on storage.objects
  for select
  to public
  using (bucket_id = 'productos');

drop policy if exists "productos_storage_insert_owner" on storage.objects;
create policy "productos_storage_insert_owner"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'productos'
    and exists (
      select 1
      from public.tenants t
      where t.id::text = split_part(name, '/', 1)
        and (t.owner_id = auth.uid()
             or exists (
               select 1
               from public.profiles p
               where p.user_id = auth.uid()
                 and p.tenant_id = t.id
             ))
    )
  );

drop policy if exists "productos_storage_delete_owner" on storage.objects;
create policy "productos_storage_delete_owner"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'productos'
    and exists (
      select 1
      from public.tenants t
      where t.id::text = split_part(name, '/', 1)
        and (t.owner_id = auth.uid()
             or exists (
               select 1
               from public.profiles p
               where p.user_id = auth.uid()
                 and p.tenant_id = t.id
             ))
    )
  );

drop policy if exists "productos_storage_update_owner" on storage.objects;
create policy "productos_storage_update_owner"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'productos'
    and exists (
      select 1
      from public.tenants t
      where t.id::text = split_part(name, '/', 1)
        and (t.owner_id = auth.uid()
             or exists (
               select 1
               from public.profiles p
               where p.user_id = auth.uid()
                 and p.tenant_id = t.id
             ))
    )
  );

-- ----------------------------------------------------------------------------
-- 4. RPC pública del catálogo
-- ----------------------------------------------------------------------------
-- Devuelve un solo jsonb con:
--   - `tenant`: { id, business_name, logo_url, brand_color, whatsapp_number,
--     catalogo_slug }
--   - `productos`: array de productos activos con su categoría.
--
-- Estructura jsonb (no relacional) para que la página pública haga UN
-- solo round-trip y renderice server-side sin más queries.
--
-- SECURITY DEFINER + grant a anon: la RPC se ejecuta con permisos del
-- owner de la función (bypasea RLS), pero INTERNAMENTE filtra:
--   - Solo devuelve datos si `catalogo_publico = true`
--   - Solo devuelve datos si `is_active = true`
--   - Solo devuelve datos si la membresía no está vencida
-- Si alguna condición falla, retorna un solo jsonb `{ tenant: null, productos: [] }`
-- para que la página renderice "Catálogo no disponible" (404 sería
-- demasiado revelador; el Owner puede querer deshabilitar y volver a
-- habilitar sin que el cliente note el cambio de estado).
--
-- Resolución del lookup: `p_lookup` puede ser el `id` UUID (links
-- antiguos) o el `catalogo_slug` (links amigables). Detectamos UUID
-- por regex.

drop function if exists public.get_catalogo_public(uuid);

create or replace function public.get_catalogo_public(p_lookup text)
returns jsonb
language plpgsql security definer set search_path = public stable as $$
declare
  v_tenant public.tenants%rowtype;
  v_productos jsonb;
  v_visible boolean;
  v_is_uuid boolean;
begin
  v_is_uuid := p_lookup ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

  if v_is_uuid then
    -- El cast ::uuid puede fallar si los bits de versión/variante no
    -- son válidos aunque la regex pase. En ese caso, caemos a la
    -- búsqueda por slug (el input "parecía" UUID pero no lo es).
    begin
      select * into v_tenant
      from public.tenants
      where id = p_lookup::uuid;
    exception when invalid_text_representation then
      v_is_uuid := false;
    end;
  end if;

  if not v_is_uuid then
    select * into v_tenant
    from public.tenants
    where catalogo_slug = p_lookup;
  end if;

  if not found then
    return jsonb_build_object('tenant', null, 'productos', '[]'::jsonb);
  end if;

  v_visible := v_tenant.catalogo_publico = true
               and v_tenant.is_active = true
               and (v_tenant.membership_end_date is null
                    or v_tenant.membership_end_date >= current_date);

  if not v_visible then
    return jsonb_build_object('tenant', null, 'productos', '[]'::jsonb);
  end if;

  select coalesce(jsonb_agg(row_to_json(p) order by p.nombre), '[]'::jsonb)
    into v_productos
  from (
    select
      pr.id,
      pr.nombre,
      pr.descripcion,
      pr.precio,
      pr.stock,
      pr.sku,
      pr.imagen_url,
      pr.category_id,
      c.nombre as categoria_nombre,
      c.color as categoria_color
    from public.productos pr
    left join public.inventory_categories c on c.id = pr.category_id
    where pr.tenant_id = v_tenant.id
      and pr.activo = true
    order by pr.nombre asc
  ) p;

  return jsonb_build_object(
    'tenant', jsonb_build_object(
      'id', v_tenant.id,
      'business_name', v_tenant.business_name,
      'logo_url', v_tenant.logo_url,
      'brand_color', v_tenant.brand_color,
      'whatsapp_number', v_tenant.whatsapp_number,
      'catalogo_slug', v_tenant.catalogo_slug
    ),
    'productos', v_productos
  );
end;
$$;

grant execute on function public.get_catalogo_public(text) to anon, authenticated;

comment on function public.get_catalogo_public(text) is
  'Catálogo público de un tenant (anon). p_lookup = id UUID o catalogo_slug. Devuelve tenant + productos activos si catalogo_publico=true y membresía vigente. Si no, retorna tenant:null.';

-- ----------------------------------------------------------------------------
-- 5. Extensión `unaccent` (defensa en profundidad)
-- ----------------------------------------------------------------------------
-- Supabase la trae pre-instalada en `public` por defecto; lo declaramos
-- explícito para entornos donde no esté (p.ej. Postgres vanilla). El
-- fallback manual con `translate()` en `slugify_tenant_name` sigue como
-- red de seguridad.

create extension if not exists unaccent;

-- =============================================================================
-- FIN migración 028
-- =============================================================================
