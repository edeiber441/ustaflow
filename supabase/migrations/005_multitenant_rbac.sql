-- =============================================================================
-- UstaFlow — Migración 005: Multi-Tenant + RBAC + Inventario/Servicios/
-- Trabajadores + Citas avanzadas + Facturación con stock + Comisiones
-- Idempotente. Ejecutar en el SQL Editor de Supabase.
-- =============================================================================
create extension if not exists "pgcrypto";
create extension if not exists "btree_gist";

-- ----------------------------------------------------------------------------
-- 0. ENUMS NUEVOS
-- ----------------------------------------------------------------------------
do $$ begin
  create type app_role as enum ('superadmin', 'owner', 'worker');
exception when duplicate_object then null; end $$;

do $$ begin
  create type linea_tipo as enum ('producto', 'servicio', 'manual');
exception when duplicate_object then null; end $$;

-- ============================================================================
-- 1. TENANTS (el negocio / organización)
-- ============================================================================
create table if not exists public.tenants (
  id                    uuid primary key default gen_random_uuid(),
  owner_id              uuid not null unique references auth.users(id) on delete cascade,
  business_name         text,
  membership_start_date date not null default current_date,
  membership_end_date   date,
  membership_period     text default 'Mensual',
  is_active             boolean not null default true,
  notes                 text,
  public_booking_token  uuid unique default gen_random_uuid(),
  allow_double_booking  boolean not null default false,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint tenants_dates_check
    check (membership_end_date is null or membership_end_date >= membership_start_date)
);
create index if not exists idx_tenants_owner on public.tenants(owner_id);
create index if not exists idx_tenants_token on public.tenants(public_booking_token);

-- ============================================================================
-- 2. PROFILES (redefinición: identidad del usuario dentro de un tenant)
-- ============================================================================
alter table public.profiles
  add column if not exists tenant_id          uuid references public.tenants(id) on delete cascade,
  add column if not exists role               app_role not null default 'owner',
  add column if not exists full_name          text,
  add column if not exists module_permissions jsonb not null default '{}'::jsonb;

create index if not exists idx_profiles_tenant on public.profiles(tenant_id);
create index if not exists idx_profiles_role   on public.profiles(role);

-- ============================================================================
-- 3. BACKFILL: cada perfil existente -> su propio tenant Owner
-- ============================================================================
insert into public.tenants
  (owner_id, business_name, membership_start_date, membership_end_date,
   membership_period, is_active, notes, public_booking_token)
select
  p.user_id, p.business_name, p.membership_start_date, p.membership_end_date,
  p.membership_period, p.is_active, p.notes,
  coalesce(p.public_booking_token, gen_random_uuid())
from public.profiles p
left join public.tenants t on t.owner_id = p.user_id
where t.id is null;

update public.profiles p
set tenant_id = t.id,
    role = 'owner',
    module_permissions = '{"clientes":true,"calendar":true,"finances":true,"invoices":true,"inventory":true,"services":true,"workers":true,"commissions":true}'::jsonb
from public.tenants t
where t.owner_id = p.user_id
  and (p.tenant_id is distinct from t.id or p.role <> 'owner');

-- ============================================================================
-- 4. NUEVAS TABLAS DE MÓDULOS
-- ============================================================================
-- 4.1 Servicios
create table if not exists public.servicios (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null references public.tenants(id) on delete cascade,
  nombre       text not null,
  precio       numeric(12,2) not null default 0 check (precio >= 0),
  duracion_min int,
  descripcion  text,
  activo       boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists idx_servicios_tenant on public.servicios(tenant_id);

-- 4.2 Inventario (productos)
create table if not exists public.productos (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null references public.tenants(id) on delete cascade,
  nombre       text not null,
  sku          text,
  precio       numeric(12,2) not null default 0 check (precio >= 0),
  stock        numeric(12,2) not null default 0 check (stock >= 0),
  descripcion  text,
  activo       boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists idx_productos_tenant on public.productos(tenant_id);

-- 4.3 Trabajadores (personal; login opcional vía user_id)
create table if not exists public.trabajadores (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     uuid not null references public.tenants(id) on delete cascade,
  user_id       uuid unique references auth.users(id) on delete set null,
  nombre        text not null,
  email         text,
  telefono      text,
  comision_pct  numeric(5,2) not null default 0 check (comision_pct >= 0 and comision_pct <= 100),
  activo        boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists idx_trabajadores_tenant on public.trabajadores(tenant_id);
create index if not exists idx_trabajadores_user   on public.trabajadores(user_id);

-- ============================================================================
-- 5. AÑADIR tenant_id A TABLAS EXISTENTES + BACKFILL
-- ============================================================================
alter table public.clientes add column if not exists tenant_id uuid references public.tenants(id) on delete cascade;
alter table public.citas    add column if not exists tenant_id uuid references public.tenants(id) on delete cascade;
alter table public.finanzas add column if not exists tenant_id uuid references public.tenants(id) on delete cascade;
alter table public.facturas add column if not exists tenant_id uuid references public.tenants(id) on delete cascade;

-- Citas: vínculo a trabajador y servicio + título/notas
alter table public.citas
  add column if not exists trabajador_id uuid references public.trabajadores(id) on delete set null,
  add column if not exists servicio_id   uuid references public.servicios(id)    on delete set null,
  add column if not exists titulo        text,
  add column if not exists notas         text;

-- Líneas de factura: tipo + referencias + trabajador (para comisión)
alter table public.factura_lineas
  add column if not exists tipo          linea_tipo not null default 'manual',
  add column if not exists producto_id   uuid references public.productos(id)    on delete set null,
  add column if not exists servicio_id   uuid references public.servicios(id)    on delete set null,
  add column if not exists trabajador_id uuid references public.trabajadores(id) on delete set null;

-- Backfill tenant_id desde el owner (user_id antiguo = owner del tenant)
update public.clientes  s set tenant_id = t.id from public.tenants t where t.owner_id = s.user_id and s.tenant_id is null;
update public.citas     s set tenant_id = t.id from public.tenants t where t.owner_id = s.user_id and s.tenant_id is null;
update public.finanzas  s set tenant_id = t.id from public.tenants t where t.owner_id = s.user_id and s.tenant_id is null;
update public.facturas  s set tenant_id = t.id from public.tenants t where t.owner_id = s.user_id and s.tenant_id is null;

create index if not exists idx_clientes_tenant      on public.clientes(tenant_id);
create index if not exists idx_citas_tenant         on public.citas(tenant_id);
create index if not exists idx_citas_trabajador     on public.citas(trabajador_id);
create index if not exists idx_finanzas_tenant      on public.finanzas(tenant_id);
create index if not exists idx_facturas_tenant      on public.facturas(tenant_id);
create index if not exists idx_flineas_producto     on public.factura_lineas(producto_id);
create index if not exists idx_flineas_trabajador   on public.factura_lineas(trabajador_id);

-- ============================================================================
-- 6. FUNCIONES HELPER PARA RLS  (SECURITY DEFINER evita recursión sobre profiles)
-- ============================================================================
create or replace function public.auth_is_superadmin()
returns boolean language sql stable as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'is_admin')::boolean, false);
$$;

create or replace function public.auth_tenant_id()
returns uuid language sql stable security definer set search_path = public as $$
  select tenant_id from public.profiles where user_id = auth.uid();
$$;

create or replace function public.auth_role()
returns text language sql stable security definer set search_path = public as $$
  select role::text from public.profiles where user_id = auth.uid();
$$;

-- Permiso por módulo: superadmin/owner => true; worker => según jsonb
create or replace function public.auth_can(p_module text)
returns boolean language sql stable security definer set search_path = public as $$
  select case
    when public.auth_is_superadmin() then true
    else coalesce((
      select case
        when p.role = 'owner' then true
        when p.role = 'worker' then coalesce((p.module_permissions ->> p_module)::boolean, false)
        else false
      end
      from public.profiles p where p.user_id = auth.uid()
    ), false)
  end;
$$;

-- ============================================================================
-- 7. TRIGGER updated_at PARA TABLAS NUEVAS
-- ============================================================================
do $$ declare r record; begin
  for r in select unnest(array['tenants','servicios','productos','trabajadores']) as tbl loop
    execute format('drop trigger if exists trg_%1$s_updated_at on public.%1$s;', r.tbl);
    execute format('create trigger trg_%1$s_updated_at before update on public.%1$s
                    for each row execute function public.set_updated_at();', r.tbl);
  end loop;
end $$;

-- ============================================================================
-- 8. TRIGGER: tolerancia a superposición (double-booking) en citas
-- ============================================================================
create or replace function public.citas_check_overlap()
returns trigger language plpgsql as $$
declare v_allow boolean;
begin
  if new.trabajador_id is null then return new; end if;
  select allow_double_booking into v_allow from public.tenants where id = new.tenant_id;
  if coalesce(v_allow, false) then return new; end if;

  if exists (
    select 1 from public.citas c
    where c.tenant_id = new.tenant_id
      and c.trabajador_id = new.trabajador_id
      and c.id <> new.id
      and c.estado in ('agendada','completada')
      and tstzrange(c.fecha_hora_inicio, c.fecha_hora_fin, '[)')
          && tstzrange(new.fecha_hora_inicio, new.fecha_hora_fin, '[)')
  ) then
    raise exception 'OVERLAP: el trabajador ya tiene una cita en ese horario'
      using errcode = 'P0001';
  end if;
  return new;
end; $$;

drop trigger if exists trg_citas_overlap on public.citas;
create trigger trg_citas_overlap
  before insert or update on public.citas
  for each row execute function public.citas_check_overlap();

-- ============================================================================
-- 9. TRIGGER: consumo de inventario al facturar productos
-- ============================================================================
create or replace function public.factura_lineas_stock()
returns trigger language plpgsql set search_path = public as $$
declare v_stock numeric;
begin
  if tg_op = 'INSERT' then
    if new.tipo = 'producto' and new.producto_id is not null then
      select stock into v_stock from public.productos where id = new.producto_id for update;
      if v_stock is null then
        raise exception 'STOCK: producto inexistente' using errcode='P0001';
      end if;
      if v_stock < new.cantidad then
        raise exception 'STOCK: stock insuficiente (disponible %, requerido %)', v_stock, new.cantidad
          using errcode='P0001';
      end if;
      update public.productos set stock = stock - new.cantidad where id = new.producto_id;
    end if;
    return new;

  elsif tg_op = 'DELETE' then
    if old.tipo = 'producto' and old.producto_id is not null then
      update public.productos set stock = stock + old.cantidad where id = old.producto_id;
    end if;
    return old;
  end if;
  return null;
end; $$;

drop trigger if exists trg_flineas_stock_ins on public.factura_lineas;
create trigger trg_flineas_stock_ins
  after insert on public.factura_lineas
  for each row execute function public.factura_lineas_stock();

drop trigger if exists trg_flineas_stock_del on public.factura_lineas;
create trigger trg_flineas_stock_del
  after delete on public.factura_lineas
  for each row execute function public.factura_lineas_stock();

-- ============================================================================
-- 10. VISTA DE COMISIONES (control interno). security_invoker => respeta RLS.
-- ============================================================================
create or replace view public.v_comisiones
with (security_invoker = true) as
  select
    fl.id              as linea_id,
    f.tenant_id        as tenant_id,
    f.id               as factura_id,
    f.numero           as numero,
    f.fecha_emision    as fecha,
    f.estado           as estado_factura,
    fl.trabajador_id   as trabajador_id,
    tr.nombre          as trabajador,
    tr.comision_pct    as comision_pct,
    fl.descripcion     as servicio,
    fl.subtotal        as monto_servicio,
    round(fl.subtotal * tr.comision_pct / 100.0, 2) as comision
  from public.factura_lineas fl
  join public.facturas    f  on f.id  = fl.factura_id
  join public.trabajadores tr on tr.id = fl.trabajador_id
  where fl.tipo = 'servicio'
    and fl.trabajador_id is not null
    and f.estado in ('emitida','pagada');

-- ============================================================================
-- 11. ROW LEVEL SECURITY
-- ============================================================================
alter table public.tenants       enable row level security;
alter table public.profiles      enable row level security;
alter table public.clientes      enable row level security;
alter table public.citas         enable row level security;
alter table public.finanzas      enable row level security;
alter table public.facturas      enable row level security;
alter table public.factura_lineas enable row level security;
alter table public.servicios     enable row level security;
alter table public.productos     enable row level security;
alter table public.trabajadores  enable row level security;

-- 11.1 TENANTS
drop policy if exists tenants_select on public.tenants;
create policy tenants_select on public.tenants for select
  using (public.auth_is_superadmin() or id = public.auth_tenant_id());

drop policy if exists tenants_update on public.tenants;
create policy tenants_update on public.tenants for update
  using (public.auth_is_superadmin() or owner_id = auth.uid())
  with check (public.auth_is_superadmin() or owner_id = auth.uid());

-- 11.2 PROFILES
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select
  using (
    public.auth_is_superadmin()
    or user_id = auth.uid()
    or (tenant_id = public.auth_tenant_id() and public.auth_role() = 'owner')
  );

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists profiles_update_owner on public.profiles;
create policy profiles_update_owner on public.profiles for update
  using (public.auth_role() = 'owner' and tenant_id = public.auth_tenant_id() and role = 'worker')
  with check (tenant_id = public.auth_tenant_id() and role = 'worker');

-- 11.3 Helper macro de políticas por módulo
do $$
declare r record;
begin
  for r in
    select * from (values
      ('clientes','clientes'),
      ('citas','calendar'),
      ('finanzas','finances'),
      ('facturas','invoices'),
      ('servicios','services'),
      ('productos','inventory'),
      ('trabajadores','workers')
    ) as x(tbl, modulo)
  loop
    execute format('drop policy if exists %1$s_select on public.%1$s;', r.tbl);
    execute format($f$create policy %1$s_select on public.%1$s for select
      using (public.auth_is_superadmin() or (tenant_id = public.auth_tenant_id() and public.auth_can(%2$L)));$f$, r.tbl, r.modulo);

    execute format('drop policy if exists %1$s_insert on public.%1$s;', r.tbl);
    execute format($f$create policy %1$s_insert on public.%1$s for insert
      with check (public.auth_is_superadmin() or (tenant_id = public.auth_tenant_id() and public.auth_can(%2$L)));$f$, r.tbl, r.modulo);

    execute format('drop policy if exists %1$s_update on public.%1$s;', r.tbl);
    execute format($f$create policy %1$s_update on public.%1$s for update
      using (public.auth_is_superadmin() or (tenant_id = public.auth_tenant_id() and public.auth_can(%2$L)))
      with check (public.auth_is_superadmin() or (tenant_id = public.auth_tenant_id() and public.auth_can(%2$L)));$f$, r.tbl, r.modulo);

    execute format('drop policy if exists %1$s_delete on public.%1$s;', r.tbl);
    execute format($f$create policy %1$s_delete on public.%1$s for delete
      using (public.auth_is_superadmin() or (tenant_id = public.auth_tenant_id() and public.auth_can(%2$L)));$f$, r.tbl, r.modulo);
  end loop;
end $$;

-- 11.4 FACTURA_LINEAS: hereda tenant+permiso de la factura padre
do $$
declare op text;
begin
  foreach op in array array['select','insert','update','delete'] loop
    execute format('drop policy if exists factura_lineas_%1$s on public.factura_lineas;', op);
  end loop;
end $$;

create policy factura_lineas_select on public.factura_lineas for select
  using (exists (select 1 from public.facturas f
    where f.id = factura_lineas.factura_id
      and (public.auth_is_superadmin() or (f.tenant_id = public.auth_tenant_id() and public.auth_can('invoices')))));

create policy factura_lineas_insert on public.factura_lineas for insert
  with check (exists (select 1 from public.facturas f
    where f.id = factura_lineas.factura_id
      and (public.auth_is_superadmin() or (f.tenant_id = public.auth_tenant_id() and public.auth_can('invoices')))));

create policy factura_lineas_update on public.factura_lineas for update
  using (exists (select 1 from public.facturas f
    where f.id = factura_lineas.factura_id
      and (public.auth_is_superadmin() or (f.tenant_id = public.auth_tenant_id() and public.auth_can('invoices')))));

create policy factura_lineas_delete on public.factura_lineas for delete
  using (exists (select 1 from public.facturas f
    where f.id = factura_lineas.factura_id
      and (public.auth_is_superadmin() or (f.tenant_id = public.auth_tenant_id() and public.auth_can('invoices')))));

-- ============================================================================
-- 12. FUNCIONES PÚBLICAS PARA EL BOOKING (sin login) — leen por token
-- ============================================================================
-- DROP defensivo: la migración 004 ya creó get_business_by_booking_token con
-- otra firma (user_id). Postgres rechaza CREATE OR REPLACE si cambia el
-- row type, así que dropeamos la firma vieja antes de recrear.
drop function if exists public.get_business_by_booking_token(uuid);

create or replace function public.get_business_by_booking_token(p_token uuid)
returns table (tenant_id uuid, business_name text, allow_double_booking boolean, is_active boolean, membership_end_date date)
language sql security definer set search_path = public stable as $$
  select id, business_name, allow_double_booking, is_active, membership_end_date
  from public.tenants where public_booking_token = p_token limit 1;
$$;

create or replace function public.get_public_services(p_token uuid)
returns table (id uuid, nombre text, precio numeric, duracion_min int)
language sql security definer set search_path = public stable as $$
  select s.id, s.nombre, s.precio, s.duracion_min
  from public.servicios s
  join public.tenants t on t.id = s.tenant_id
  where t.public_booking_token = p_token and s.activo
  order by s.nombre;
$$;

create or replace function public.get_public_workers(p_token uuid)
returns table (id uuid, nombre text)
language sql security definer set search_path = public stable as $$
  select tr.id, tr.nombre
  from public.trabajadores tr
  join public.tenants t on t.id = tr.tenant_id
  where t.public_booking_token = p_token and tr.activo
  order by tr.nombre;
$$;

grant execute on function public.get_business_by_booking_token(uuid) to anon, authenticated;
grant execute on function public.get_public_services(uuid)         to anon, authenticated;
grant execute on function public.get_public_workers(uuid)          to anon, authenticated;

-- =============================================================================
-- FIN migración 005
-- =============================================================================
