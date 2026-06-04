-- =============================================================================
-- UstaFlow — Migración 010: Categorías de inventario
-- =============================================================================
-- OBJETIVO:
--   * Crear tabla `inventory_categories` (id, tenant_id, nombre, color,
--     descripcion) por tenant.
--   * Añadir `category_id` (nullable FK) a `productos`.
--   * RLS: cada tenant gestiona sus categorías; superadmin ve todas.
--   * Trigger updated_at.
--   * Idempotente.
-- =============================================================================

-- ----------------------------------------------------------------------------
-- 1. TABLA inventory_categories
-- ----------------------------------------------------------------------------
create table if not exists public.inventory_categories (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null references public.tenants(id) on delete cascade,
  nombre       text not null,
  -- Color en formato #rrggbb (libre, cualquier hex). Default gris neutro.
  color        text not null default '#6b7280'
                 check (color ~* '^#([0-9a-fA-F]{6})$'),
  descripcion  text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create unique index if not exists uq_inventory_categories_tenant_nombre
  on public.inventory_categories(tenant_id, lower(nombre));
create index if not exists idx_inventory_categories_tenant
  on public.inventory_categories(tenant_id);

-- ----------------------------------------------------------------------------
-- 2. AÑADIR category_id A productos (nullable FK a inventory_categories)
-- ----------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name   = 'productos'
      and column_name  = 'category_id'
  ) then
    alter table public.productos
      add column category_id uuid
        references public.inventory_categories(id)
        on delete set null;
  end if;
  create index if not exists idx_productos_category on public.productos(category_id);
end $$;

-- ----------------------------------------------------------------------------
-- 3. TRIGGER updated_at
-- ----------------------------------------------------------------------------
do $$
begin
  drop trigger if exists trg_inventory_categories_updated_at
    on public.inventory_categories;
end $$;
create trigger trg_inventory_categories_updated_at
  before update on public.inventory_categories
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY
-- ----------------------------------------------------------------------------
alter table public.inventory_categories enable row level security;

drop policy if exists inventory_categories_select on public.inventory_categories;
create policy inventory_categories_select on public.inventory_categories for select
  using (public.auth_is_superadmin() or tenant_id = public.auth_tenant_id());

drop policy if exists inventory_categories_insert on public.inventory_categories;
create policy inventory_categories_insert on public.inventory_categories for insert
  with check (public.auth_is_superadmin() or (tenant_id = public.auth_tenant_id() and public.auth_can('inventory')));

drop policy if exists inventory_categories_update on public.inventory_categories;
create policy inventory_categories_update on public.inventory_categories for update
  using (public.auth_is_superadmin() or (tenant_id = public.auth_tenant_id() and public.auth_can('inventory')))
  with check (public.auth_is_superadmin() or (tenant_id = public.auth_tenant_id() and public.auth_can('inventory')));

drop policy if exists inventory_categories_delete on public.inventory_categories;
create policy inventory_categories_delete on public.inventory_categories for delete
  using (public.auth_is_superadmin() or (tenant_id = public.auth_tenant_id() and public.auth_can('inventory')));

-- ----------------------------------------------------------------------------
-- 5. RLS para la nueva columna category_id en productos
--    (las políticas existentes ya controlan tenant+can('inventory');
--     basta con permitir nulls en delete set null)
-- ----------------------------------------------------------------------------
-- No requiere cambios: la política productos_update ya cubre updates y
-- el ON DELETE SET NULL de la FK no viola RLS porque la fila padre se borra
-- en cascada de tenant, no por update directo de category_id.

-- =============================================================================
-- FIN migración 010
-- =============================================================================
