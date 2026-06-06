-- ----------------------------------------------------------------------------
-- 020_finanzas_origen.sql
-- Desacoplar la lógica de "ingreso automático por factura" del string 'AUTO: '
-- en la descripción. Ahora finanzas.origen + finanzas.factura_id son la fuente
-- de verdad. La descripción sigue siendo informativa (no cambia de formato).
-- ----------------------------------------------------------------------------

-- 1. Columnas nuevas (idempotente)
alter table public.finanzas
  add column if not exists origen text;

alter table public.finanzas
  add column if not exists factura_id uuid references public.facturas(id) on delete set null;

-- 2. CHECK constraint para 'origen' (idempotente: se recrea siempre)
do $$
begin
  if exists (
    select 1 from pg_constraint where conname = 'finanzas_origen_check'
  ) then
    alter table public.finanzas drop constraint finanzas_origen_check;
  end if;
  alter table public.finanzas
    add constraint finanzas_origen_check
    check (origen is null or origen in ('manual', 'factura', 'inicial'));
end $$;

-- 3. Backfill de filas existentes
--    a) Los ingresos 'AUTO: ...' pasan a origen='factura' y enlazan con la factura
update public.finanzas f
   set origen = 'factura',
       factura_id = fac.id
  from public.facturas fac
 where fac.tenant_id = f.tenant_id
   and fac.numero = split_part(substring(f.descripcion from '^AUTO: ([^ ]+)'), ' ', 1)
   and (f.descripcion like 'AUTO: %')
   and f.origen is null;

--    b) El resto se marca como 'manual' por defecto
update public.finanzas
   set origen = 'manual'
 where origen is null;

-- 4. Índices
create index if not exists idx_finanzas_origen    on public.finanzas(tenant_id, origen);
create index if not exists idx_finanzas_factura_id on public.finanzas(factura_id);

-- 5. Reemplazar el trigger para que use la nueva columna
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
        and f.factura_id = new.id
        and f.origen = 'factura'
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

    v_ganancia_neta := new.total - v_comision_total;
    if v_ganancia_neta < 0 then
      v_ganancia_neta := 0;
    end if;

    insert into public.finanzas
      (tenant_id, user_id, tipo, monto, fecha, descripcion, origen, factura_id)
    values
      (new.tenant_id, auth.uid(), 'ingreso', v_ganancia_neta,
       new.fecha_emision,
       'AUTO: ' || new.numero || ' (ganancia neta)',
       'factura',
       new.id);
  end if;

  -- Si una factura pagada vuelve a 'emitida' o 'no_pagada', revertir el ingreso AUTO
  if old.estado = 'pagada' and new.estado in ('emitida','no_pagada') then
    delete from public.finanzas
      where tenant_id = new.tenant_id
        and factura_id = new.id
        and origen = 'factura';
  end if;

  return new;
end; $$;

-- El trigger se mantiene (drop+create) por si quedó viejo
drop trigger if exists trg_facturas_auto_ingreso on public.facturas;
create trigger trg_facturas_auto_ingreso
  after insert or update of estado on public.facturas
  for each row execute function public.facturas_auto_ingreso();
