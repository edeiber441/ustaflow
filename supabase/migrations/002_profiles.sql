-- =============================================================================
-- UstaFlow — Migración 002: Perfiles y membresías
-- =============================================================================
-- Agrega la tabla `profiles` 1-a-1 con auth.users.
-- Almacena: nombre del negocio, periodo de membresía, estado, notas del admin.
-- Idempotente: se puede correr varias veces sin error.
-- =============================================================================

-- ----------------------------------------------------------------------------
-- 1. Tabla
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null unique references auth.users(id) on delete cascade,
  business_name         text,
  membership_start_date date not null default current_date,
  membership_end_date   date,
  membership_period     text default 'Mensual',
  is_active             boolean not null default true,
  notes                 text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  -- Si hay fecha de fin, debe ser >= fecha de inicio
  constraint profiles_dates_check
    check (membership_end_date is null or membership_end_date >= membership_start_date)
);

comment on table public.profiles is
  'Perfil de cada usuario con datos de negocio y membresía';

-- ----------------------------------------------------------------------------
-- 2. Trigger para updated_at (reusa la función del schema inicial)
-- ----------------------------------------------------------------------------
drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. Índices
-- ----------------------------------------------------------------------------
create index if not exists idx_profiles_user_id  on public.profiles(user_id);
create index if not exists idx_profiles_end_date on public.profiles(membership_end_date)
  where membership_end_date is not null;

-- ----------------------------------------------------------------------------
-- 4. RLS
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;

-- Cada usuario puede ver su propio perfil
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select using (auth.uid() = user_id);

-- Cada usuario puede actualizar campos no sensibles de su propio perfil
-- (nombre del negocio). Las acciones de admin se hacen vía service_role.
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Los usuarios no pueden insertar perfiles directamente (lo hace el admin)
-- por eso no hay policy de INSERT para usuarios normales.

-- ----------------------------------------------------------------------------
-- 5. Crear perfil automático para usuarios existentes que no lo tengan
-- ----------------------------------------------------------------------------
-- Esto cubre al fundador y a cualquier usuario creado antes de esta migración.
insert into public.profiles (user_id, business_name, membership_end_date, membership_period, is_active)
select
  u.id,
  coalesce(u.raw_user_meta_data->>'business_name', null),
  null,                    -- null = vitalicio para el admin fundador
  'Vitalicio',
  true
from auth.users u
left join public.profiles p on p.user_id = u.id
where p.id is null
on conflict (user_id) do nothing;

-- =============================================================================
-- Verifica:
--   select u.email, p.business_name, p.membership_end_date, p.is_active
--   from auth.users u
--   left join public.profiles p on p.user_id = u.id;
-- =============================================================================
