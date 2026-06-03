-- =============================================================================
-- UstaFlow — Schema inicial
-- =============================================================================
-- Cómo ejecutar:
--   1. Ir a https://supabase.com/dashboard/project/bpchmwoerbxwvrapjcqr/sql
--   2. New query
--   3. Pegar todo este archivo
--   4. Click en "Run" (o Ctrl/Cmd + Enter)
--
-- Idempotente: se puede correr varias veces sin error.
-- =============================================================================

-- 0. Extensión para generar UUIDs (incluida por defecto en Supabase)
create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. Tipos enumerados (en español, alineados con la UI)
-- ----------------------------------------------------------------------------
do $$ begin
  create type estado_cita as enum (
    'agendada', 'completada', 'cancelada', 'no_asistio'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type tipo_movimiento as enum ('ingreso', 'gasto');
exception when duplicate_object then null; end $$;

-- ----------------------------------------------------------------------------
-- 2. Tablas
-- ----------------------------------------------------------------------------

-- 2.1 clientes
create table if not exists public.clientes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  nombre      text not null,
  email       text,
  telefono    text,
  notas       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- 2.2 citas
create table if not exists public.citas (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users(id) on delete cascade,
  cliente_id        uuid references public.clientes(id) on delete set null,
  fecha_hora_inicio timestamptz not null,
  fecha_hora_fin    timestamptz not null,
  estado            estado_cita not null default 'agendada',
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint citas_horas_validas check (fecha_hora_fin > fecha_hora_inicio)
);

-- 2.3 finanzas
create table if not exists public.finanzas (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  tipo        tipo_movimiento not null,
  monto       numeric(12, 2) not null check (monto >= 0),
  fecha       date not null default current_date,
  descripcion text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 3. Índices (aceleran búsquedas por dueño y por fecha)
-- ----------------------------------------------------------------------------
create index if not exists idx_clientes_user_id  on public.clientes(user_id);
create index if not exists idx_citas_user_id     on public.citas(user_id);
create index if not exists idx_citas_cliente_id  on public.citas(cliente_id);
create index if not exists idx_citas_fecha       on public.citas(user_id, fecha_hora_inicio);
create index if not exists idx_finanzas_user_id  on public.finanzas(user_id);
create index if not exists idx_finanzas_fecha    on public.finanzas(user_id, fecha desc);

-- ----------------------------------------------------------------------------
-- 4. Trigger genérico para updated_at
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_clientes_updated_at on public.clientes;
create trigger trg_clientes_updated_at
  before update on public.clientes
  for each row execute function public.set_updated_at();

drop trigger if exists trg_citas_updated_at on public.citas;
create trigger trg_citas_updated_at
  before update on public.citas
  for each row execute function public.set_updated_at();

drop trigger if exists trg_finanzas_updated_at on public.finanzas;
create trigger trg_finanzas_updated_at
  before update on public.finanzas
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. Row Level Security (cada usuario solo ve/edita sus propios registros)
-- ----------------------------------------------------------------------------
alter table public.clientes enable row level security;
alter table public.citas    enable row level security;
alter table public.finanzas enable row level security;

-- 5.1 clientes
drop policy if exists clientes_select_own on public.clientes;
create policy clientes_select_own on public.clientes
  for select using (auth.uid() = user_id);

drop policy if exists clientes_insert_own on public.clientes;
create policy clientes_insert_own on public.clientes
  for insert with check (auth.uid() = user_id);

drop policy if exists clientes_update_own on public.clientes;
create policy clientes_update_own on public.clientes
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists clientes_delete_own on public.clientes;
create policy clientes_delete_own on public.clientes
  for delete using (auth.uid() = user_id);

-- 5.2 citas
drop policy if exists citas_select_own on public.citas;
create policy citas_select_own on public.citas
  for select using (auth.uid() = user_id);

drop policy if exists citas_insert_own on public.citas;
create policy citas_insert_own on public.citas
  for insert with check (auth.uid() = user_id);

drop policy if exists citas_update_own on public.citas;
create policy citas_update_own on public.citas
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists citas_delete_own on public.citas;
create policy citas_delete_own on public.citas
  for delete using (auth.uid() = user_id);

-- 5.3 finanzas
drop policy if exists finanzas_select_own on public.finanzas;
create policy finanzas_select_own on public.finanzas
  for select using (auth.uid() = user_id);

drop policy if exists finanzas_insert_own on public.finanzas;
create policy finanzas_insert_own on public.finanzas
  for insert with check (auth.uid() = user_id);

drop policy if exists finanzas_update_own on public.finanzas;
create policy finanzas_update_own on public.finanzas
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists finanzas_delete_own on public.finanzas;
create policy finanzas_delete_own on public.finanzas
  for delete using (auth.uid() = user_id);

-- =============================================================================
-- Listo. Verifica en Table Editor que veas: clientes, citas, finanzas.
-- =============================================================================
