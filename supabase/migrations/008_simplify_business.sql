-- =============================================================================
-- UstaFlow — Migración 008: Lógica de negocio simplificada
-- =============================================================================
-- OBJETIVO:
--   1. Facturas: eliminar estados borrador/vencida/anulada y dejar solo
--      emitida/pagada/no_pagada. Quitar fecha_vencimiento, tasa_impuesto e
--      impuestos. total = subtotal.
--   2. Trabajadores: añadir dos comisiones diferenciadas
--      (comision_pct_servicio, comision_pct_producto). Mantener
--      comision_pct por compatibilidad pero marcarla como legacy.
--   3. Finanzas:
--        a. Restringir RLS al Owner (Worker NO ve/edita).
--        b. Añadir columnas producto_id + cantidad a finanzas para enlazar
--           un gasto con un producto del inventario.
--        c. Trigger: al insertar un gasto con producto_id, SUMAR al stock
--           del producto correspondiente.
--        d. Trigger: cuando una factura pasa a 'pagada' (estado anterior
--           distinto a 'pagada'), generar automáticamente un ingreso en
--           finanzas por la GANANCIA NETA del Owner
--           (total facturado - comisiones de trabajadores).
--   4. Idempotente. Se puede re-ejecutar sin error.
-- =============================================================================

-- ----------------------------------------------------------------------------
-- 1. ENUM estado_factura: nuevos valores permitidos
-- ----------------------------------------------------------------------------
-- Postgres no permite DROP VALUE de un enum, así que creamos uno nuevo
-- y migramos la columna. Mantenemos el nombre `estado_factura` para no
-- romper el código cliente.
do $$ begin
  create type estado_factura_new as enum ('emitida', 'pagada', 'no_pagada');
exception when duplicate_object then null; end $$;

-- Renombrar el enum antiguo y promover el nuevo
do $$
begin
  -- Si existe el viejo, lo renombramos para preservarlo como backup
  if exists (select 1 from pg_type where typname = 'estado_factura') then
    -- Sólo si el viejo no es ya el nuevo
    if not exists (
      select 1 from pg_type t
      join pg_enum e on e.enumtypid = t.oid
      where t.typname = 'estado_factura'
      group by t.oid
      having count(*) = 3
    ) then
      alter type estado_factura rename to estado_factura_legacy;
    end if;
  end if;
exception when others then
  -- Si el rename falla porque ya está renombrado, ignorar
  null;
end $$;

-- Asegurar que la columna usa el nuevo tipo
do $$
begin
  if exists (select 1 from pg_type where typname = 'estado_factura_new') then
    -- Crear el tipo destino si no existe aún bajo el nombre final
    if not exists (select 1 from pg_type where typname = 'estado_factura') then
      alter type estado_factura_new rename to estado_factura;
    end if;
  end if;
end $$;

-- Migrar la columna de facturas al nuevo enum y normalizar valores
--
-- IMPORTANTE: la vista `v_comisiones` tiene una regla _RETURN que depende de
-- la columna `estado`, así que hay que DESPLEGAR la vista ANTES de alterar el
-- tipo. La recreamos más abajo (sección 4) con la nueva definición.
do $$
begin
  if exists (select 1 from information_schema.views
             where table_schema='public' and table_name='v_comisiones') then
    drop view public.v_comisiones;
  end if;
end $$;

do $$
begin
  -- Mapear estados antiguos a los 3 nuevos
  if exists (select 1 from information_schema.columns
             where table_schema='public' and table_name='facturas' and column_name='estado') then
    -- 1) Quitar el default viejo: el default del enum anterior no se puede
    --    convertir al nuevo tipo, así que lo removemos antes del ALTER TYPE.
    alter table public.facturas alter column estado drop default;

    -- 2) Convertir a text
    alter table public.facturas
      alter column estado type text using estado::text;

    -- 3) Normalizar valores al nuevo dominio
    update public.facturas set estado = 'emitida'
      where estado in ('borrador','vencida','anulada');
    update public.facturas set estado = 'pagada'
      where estado = 'pagada';
    update public.facturas set estado = 'no_pagada'
      where estado not in ('emitida','pagada','no_pagada');

    -- 4) Convertir al nuevo enum
    alter table public.facturas
      alter column estado type estado_factura using estado::estado_factura;

    -- 5) Volver a poner el default y NOT NULL
    alter table public.facturas
      alter column estado set default 'emitida';
    alter table public.facturas
      alter column estado set not null;
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 2. FACTURAS: quitar fecha_vencimiento, tasa_impuesto, impuestos.
--    total = subtotal (recalculamos por seguridad).
-- ----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema='public' and table_name='facturas' and column_name='fecha_vencimiento') then
    alter table public.facturas drop column fecha_vencimiento;
  end if;
  if exists (select 1 from information_schema.columns
             where table_schema='public' and table_name='facturas' and column_name='tasa_impuesto') then
    alter table public.facturas drop column tasa_impuesto;
  end if;
  if exists (select 1 from information_schema.columns
             where table_schema='public' and table_name='facturas' and column_name='impuestos') then
    alter table public.facturas drop column impuestos;
  end if;
end $$;

-- Actualizar constraint de totales no negativos
do $$
begin
  if exists (select 1 from pg_constraint where conname = 'facturas_totals_nonneg') then
    alter table public.facturas drop constraint facturas_totals_nonneg;
  end if;
  alter table public.facturas
    add constraint facturas_totals_nonneg check (subtotal >= 0 and total >= 0);
end $$;

-- Forzar total = subtotal (la UI no maneja impuestos). Recalcular primero.
update public.facturas set total = subtotal where total <> subtotal;

-- ----------------------------------------------------------------------------
-- 3. TRABAJADORES: comisiones diferenciadas
-- ----------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema='public' and table_name='trabajadores'
                   and column_name='comision_pct_servicio') then
    alter table public.trabajadores
      add column comision_pct_servicio numeric(5,2) not null default 0
        check (comision_pct_servicio >= 0 and comision_pct_servicio <= 100);
  end if;
  if not exists (select 1 from information_schema.columns
                 where table_schema='public' and table_name='trabajadores'
                   and column_name='comision_pct_producto') then
    alter table public.trabajadores
      add column comision_pct_producto numeric(5,2) not null default 0
        check (comision_pct_producto >= 0 and comision_pct_producto <= 100);
  end if;
end $$;

-- Backfill: si el campo legacy comision_pct existe, copiar como servicio
update public.trabajadores
  set comision_pct_servicio = comision_pct
  where comision_pct_servicio = 0 and comision_pct > 0;

-- ----------------------------------------------------------------------------
-- 4. VISTA DE COMISIONES: usar las dos comisiones diferenciadas
-- ----------------------------------------------------------------------------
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
    fl.tipo            as linea_tipo,
    fl.subtotal        as monto_servicio,
    fl.precio_unitario as precio_unitario,
    fl.cantidad        as cantidad,
    tr.comision_pct_servicio as comision_pct_servicio,
    tr.comision_pct_producto as comision_pct_producto,
    case
      when fl.tipo = 'servicio' then
        round(fl.subtotal * tr.comision_pct_servicio / 100.0, 2)
      when fl.tipo = 'producto' then
        round(fl.subtotal * tr.comision_pct_producto / 100.0, 2)
      else 0
    end as comision
  from public.factura_lineas fl
  join public.facturas    f  on f.id  = fl.factura_id
  join public.trabajadores tr on tr.id = fl.trabajador_id
  where fl.trabajador_id is not null
    and fl.tipo in ('servicio','producto')
    and f.estado in ('emitida','pagada','no_pagada');

-- ----------------------------------------------------------------------------
-- 5. FINANZAS: columnas para enlazar gastos a productos del inventario
-- ----------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema='public' and table_name='finanzas' and column_name='producto_id') then
    alter table public.finanzas
      add column producto_id uuid references public.productos(id) on delete set null;
  end if;
  if not exists (select 1 from information_schema.columns
                 where table_schema='public' and table_name='finanzas' and column_name='cantidad') then
    alter table public.finanzas
      add column cantidad numeric(12,2) not null default 0 check (cantidad >= 0);
  end if;
  create index if not exists idx_finanzas_producto on public.finanzas(producto_id);
end $$;

-- ----------------------------------------------------------------------------
-- 6. TRIGGER: al guardar un gasto enlazado a un producto, SUMAR al stock.
-- ----------------------------------------------------------------------------
create or replace function public.finanzas_stock_add()
returns trigger language plpgsql as $$
begin
  -- Solo aplica a gastos con producto vinculado
  if new.tipo = 'gasto' and new.producto_id is not null and new.cantidad > 0 then
    update public.productos
      set stock = stock + new.cantidad
      where id = new.producto_id;
  end if;
  return new;
end; $$;

drop trigger if exists trg_finanzas_stock_add on public.finanzas;
create trigger trg_finanzas_stock_add
  after insert on public.finanzas
  for each row execute function public.finanzas_stock_add();

-- Si se actualiza la cantidad/producto de un gasto, ajustar inventario
create or replace function public.finanzas_stock_sync()
returns trigger language plpgsql as $$
declare
  v_diff numeric;
begin
  -- Caso 1: cambio de cantidad en el mismo producto de un gasto enlazado
  if new.tipo = 'gasto' and new.producto_id is not null
     and old.producto_id = new.producto_id then
    v_diff := coalesce(new.cantidad,0) - coalesce(old.cantidad,0);
    if v_diff <> 0 then
      update public.productos set stock = stock + v_diff
        where id = new.producto_id;
    end if;
  end if;

  -- Caso 2: se eliminó el enlace o cambió a ingreso -> revertir el alta previa
  if (old.tipo = 'gasto' and old.producto_id is not null and old.cantidad > 0)
     and (new.tipo <> 'gasto' or new.producto_id is null
          or new.producto_id <> old.producto_id) then
    update public.productos set stock = stock - old.cantidad
      where id = old.producto_id;
  end if;

  -- Caso 3: se cambió el producto del gasto (A → B) con la misma cantidad
  if new.tipo = 'gasto'
     and old.producto_id is not null
     and new.producto_id is not null
     and old.producto_id <> new.producto_id
     and old.cantidad > 0 then
    -- Branch 2 ya restó A; ahora sumamos la nueva cantidad a B
    update public.productos set stock = stock + new.cantidad
      where id = new.producto_id;
  end if;

  return new;
end; $$;

drop trigger if exists trg_finanzas_stock_sync on public.finanzas;
create trigger trg_finanzas_stock_sync
  after update on public.finanzas
  for each row execute function public.finanzas_stock_sync();

-- Si se elimina un gasto enlazado, revertir el stock
create or replace function public.finanzas_stock_remove()
returns trigger language plpgsql as $$
begin
  if old.tipo = 'gasto' and old.producto_id is not null and old.cantidad > 0 then
    update public.productos set stock = stock - old.cantidad
      where id = old.producto_id;
  end if;
  return old;
end; $$;

drop trigger if exists trg_finanzas_stock_remove on public.finanzas;
create trigger trg_finanzas_stock_remove
  after delete on public.finanzas
  for each row execute function public.finanzas_stock_remove();

-- ----------------------------------------------------------------------------
-- 7. TRIGGER: al pasar una factura a 'pagada', crear un ingreso automático
--    en finanzas con la GANANCIA NETA del Owner
--    (total - suma de comisiones a trabajadores).
-- ----------------------------------------------------------------------------
create or replace function public.facturas_auto_ingreso()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_comision_total numeric;
  v_ganancia_neta  numeric;
  v_existe_ingreso boolean;
begin
  -- Solo cuando se TRANSICIONA a 'pagada'
  if new.estado = 'pagada' and (old.estado is null or old.estado <> 'pagada') then
    -- Evitar duplicar si ya existe un ingreso AUTO de esta factura
    select exists(
      select 1 from public.finanzas f
      where f.tenant_id = new.tenant_id
        and f.descripcion like 'AUTO: ' || new.numero || ' (%'
    ) into v_existe_ingreso;
    if v_existe_ingreso then
      return new;
    end if;

    -- Sumar comisiones de todas las líneas con trabajador asignado
    select coalesce(sum(
      case
        when fl.tipo = 'servicio' then round(fl.subtotal * tr.comision_pct_servicio / 100.0, 2)
        when fl.tipo = 'producto' then round(fl.subtotal * tr.comision_pct_producto / 100.0, 2)
        else 0
      end
    ), 0)
    into v_comision_total
    from public.factura_lineas fl
    left join public.trabajadores tr on tr.id = fl.trabajador_id
    where fl.factura_id = new.id;

    v_ganancia_neta := round(new.total - v_comision_total, 2);

    if v_ganancia_neta < 0 then
      v_ganancia_neta := 0;
    end if;

    insert into public.finanzas
      (tenant_id, user_id, tipo, monto, fecha, descripcion)
    values
      (new.tenant_id, auth.uid(), 'ingreso', v_ganancia_neta,
       new.fecha_emision,
       'AUTO: ' || new.numero || ' (ganancia neta)');
  end if;

  -- Si una factura pagada vuelve a 'emitida' o 'no_pagada', revertir el ingreso AUTO
  if old.estado = 'pagada' and new.estado in ('emitida','no_pagada') then
    delete from public.finanzas
      where tenant_id = new.tenant_id
        and descripcion like 'AUTO: ' || new.numero || ' (%';
  end if;

  return new;
end; $$;

drop trigger if exists trg_facturas_auto_ingreso on public.facturas;
create trigger trg_facturas_auto_ingreso
  after insert or update of estado on public.facturas
  for each row execute function public.facturas_auto_ingreso();

-- ----------------------------------------------------------------------------
-- 8. RLS: FINANZAS solo Owner (y SuperAdmin)
-- ----------------------------------------------------------------------------
-- Helper: ¿es Owner del tenant actual o SuperAdmin?
create or replace function public.auth_is_owner()
returns boolean language sql stable security definer set search_path = public as $$
  select case
    when public.auth_is_superadmin() then true
    when public.auth_role() = 'owner' then true
    else false
  end;
$$;

-- Reemplazar las 4 políticas de finanzas para que SOLO owner/superadmin
do $$
begin
  drop policy if exists finanzas_select on public.finanzas;
  drop policy if exists finanzas_insert on public.finanzas;
  drop policy if exists finanzas_update on public.finanzas;
  drop policy if exists finanzas_delete on public.finanzas;

  create policy finanzas_select on public.finanzas for select
    using (public.auth_is_superadmin() or (tenant_id = public.auth_tenant_id() and public.auth_is_owner()));
  create policy finanzas_insert on public.finanzas for insert
    with check (public.auth_is_superadmin() or (tenant_id = public.auth_tenant_id() and public.auth_is_owner()));
  create policy finanzas_update on public.finanzas for update
    using (public.auth_is_superadmin() or (tenant_id = public.auth_tenant_id() and public.auth_is_owner()))
    with check (public.auth_is_superadmin() or (tenant_id = public.auth_tenant_id() and public.auth_is_owner()));
  create policy finanzas_delete on public.finanzas for delete
    using (public.auth_is_superadmin() or (tenant_id = public.auth_tenant_id() and public.auth_is_owner()));
end $$;

-- ----------------------------------------------------------------------------
-- 9. Limpieza del enum legacy y del enum new huérfano (idempotencia)
-- ----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_type where typname = 'estado_factura_legacy') then
    drop type estado_factura_legacy;
  end if;
  -- Si en una re-ejecución quedó un `estado_factura_new` huérfano (porque la
  -- primera vez ya se renombró), eliminarlo para no acumular basura.
  if exists (select 1 from pg_type where typname = 'estado_factura_new') then
    drop type estado_factura_new;
  end if;
end $$;

-- =============================================================================
-- FIN migración 008
-- =============================================================================
