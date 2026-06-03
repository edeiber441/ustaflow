-- =============================================================================
-- UstaFlow — Migración 003: Facturas
-- =============================================================================
-- Tablas:
--   public.facturas        (cabecera: número, fechas, totales, estado)
--   public.factura_lineas  (líneas: descripción, cantidad, precio)
-- Idempotente.
-- =============================================================================

-- ----------------------------------------------------------------------------
-- 1. Enum de estado
-- ----------------------------------------------------------------------------
do $$ begin
  create type estado_factura as enum (
    'borrador', 'emitida', 'pagada', 'vencida', 'anulada'
  );
exception when duplicate_object then null; end $$;

-- ----------------------------------------------------------------------------
-- 2. Tabla facturas
-- ----------------------------------------------------------------------------
create table if not exists public.facturas (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references auth.users(id) on delete cascade,
  cliente_id          uuid references public.clientes(id) on delete set null,
  numero              text not null,
  fecha_emision       date not null default current_date,
  fecha_vencimiento   date,
  estado              estado_factura not null default 'borrador',
  subtotal            numeric(12, 2) not null default 0,
  tasa_impuesto       numeric(5, 2)  not null default 0,
  impuestos           numeric(12, 2) not null default 0,
  total               numeric(12, 2) not null default 0,
  notas               text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  -- Numeración única por dueño
  unique (user_id, numero),
  -- Fechas coherentes
  constraint facturas_dates_check
    check (fecha_vencimiento is null or fecha_vencimiento >= fecha_emision),
  -- Totales no negativos
  constraint facturas_totals_nonneg
    check (subtotal >= 0 and impuestos >= 0 and total >= 0 and tasa_impuesto >= 0)
);

comment on table public.facturas is
  'Cabecera de factura emitida por el usuario';

-- ----------------------------------------------------------------------------
-- 3. Tabla factura_lineas
-- ----------------------------------------------------------------------------
create table if not exists public.factura_lineas (
  id              uuid primary key default gen_random_uuid(),
  factura_id      uuid not null references public.facturas(id) on delete cascade,
  descripcion     text not null,
  cantidad        numeric(12, 2) not null default 1,
  precio_unitario numeric(12, 2) not null default 0,
  subtotal        numeric(12, 2) not null default 0,
  orden           int  not null default 0,
  created_at      timestamptz not null default now(),
  constraint factura_lineas_qty_pos check (cantidad > 0),
  constraint factura_lineas_precio_nonneg check (precio_unitario >= 0)
);

comment on table public.factura_lineas is
  'Líneas de detalle de cada factura';

-- ----------------------------------------------------------------------------
-- 4. Triggers updated_at
-- ----------------------------------------------------------------------------
drop trigger if exists trg_facturas_updated_at on public.facturas;
create trigger trg_facturas_updated_at
  before update on public.facturas
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. Índices
-- ----------------------------------------------------------------------------
create index if not exists idx_facturas_user_id    on public.facturas(user_id);
create index if not exists idx_facturas_cliente_id on public.facturas(cliente_id);
create index if not exists idx_facturas_estado      on public.facturas(estado);
create index if not exists idx_facturas_fecha      on public.facturas(user_id, fecha_emision desc);
create index if not exists idx_factura_lineas_factura_id on public.factura_lineas(factura_id);

-- ----------------------------------------------------------------------------
-- 6. RLS
-- ----------------------------------------------------------------------------
alter table public.facturas       enable row level security;
alter table public.factura_lineas enable row level security;

-- 6.1 facturas: el dueño hace todo
drop policy if exists facturas_select_own on public.facturas;
create policy facturas_select_own on public.facturas
  for select using (auth.uid() = user_id);

drop policy if exists facturas_insert_own on public.facturas;
create policy facturas_insert_own on public.facturas
  for insert with check (auth.uid() = user_id);

drop policy if exists facturas_update_own on public.facturas;
create policy facturas_update_own on public.facturas
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists facturas_delete_own on public.facturas;
create policy facturas_delete_own on public.facturas
  for delete using (auth.uid() = user_id);

-- 6.2 factura_lineas: el acceso se hereda de la factura padre
drop policy if exists factura_lineas_select_own on public.factura_lineas;
create policy factura_lineas_select_own on public.factura_lineas
  for select using (
    exists (
      select 1 from public.facturas f
      where f.id = factura_lineas.factura_id and f.user_id = auth.uid()
    )
  );

drop policy if exists factura_lineas_insert_own on public.factura_lineas;
create policy factura_lineas_insert_own on public.factura_lineas
  for insert with check (
    exists (
      select 1 from public.facturas f
      where f.id = factura_lineas.factura_id and f.user_id = auth.uid()
    )
  );

drop policy if exists factura_lineas_update_own on public.factura_lineas;
create policy factura_lineas_update_own on public.factura_lineas
  for update using (
    exists (
      select 1 from public.facturas f
      where f.id = factura_lineas.factura_id and f.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.facturas f
      where f.id = factura_lineas.factura_id and f.user_id = auth.uid()
    )
  );

drop policy if exists factura_lineas_delete_own on public.factura_lineas;
create policy factura_lineas_delete_own on public.factura_lineas
  for delete using (
    exists (
      select 1 from public.facturas f
      where f.id = factura_lineas.factura_id and f.user_id = auth.uid()
    )
  );

-- =============================================================================
-- Verifica:
--   select numero, fecha_emision, estado, total from public.facturas;
--   select count(*) from public.factura_lineas;
-- =============================================================================
