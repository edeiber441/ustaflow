-- =============================================================================
-- UstaFlow — Migración 006: Consolidación Multi-Tenant
-- =============================================================================
-- OBJETIVO:
--   1. Rellenar tenant_id en clientes/citas/finanzas/facturas que quedaron NULL
--      tras la 005 (incluye filas creadas por Workers: se mapea por profiles
--      y, como fallback, por tenants.owner_id).
--   2. Eliminar las políticas RLS legacy *_*_own (basadas en user_id). Tras
--      esto, la única fuente de verdad para clientes/citas/finanzas/facturas
--      son las políticas de tenant_id+auth_can (de la 005) y, en el caso
--      particular de las líneas, las políticas que heredan de la cabecera.
--   3. Cambiar la numeración de facturas para que sea única por tenant (no
--      por usuario) y exponer un RPC atómico next_factura_numero(p_tenant).
--
-- EJECUCIÓN:
--   - Pegar y correr en el SQL Editor de Supabase.
--   - Requiere que la 005 esté aplicada.
--   - Idempotente: re-ejecuciones son no-op.
--
-- VALIDACIÓN POST-MIGRACIÓN (correr aparte):
--   select count(*) from public.clientes  where tenant_id is null; -- 0
--   select count(*) from public.citas     where tenant_id is null; -- 0
--   select count(*) from public.finanzas  where tenant_id is null; -- 0
--   select count(*) from public.facturas  where tenant_id is null; -- 0
-- =============================================================================

-- ----------------------------------------------------------------------------
-- 1. BACKFILL tenant_id
-- ----------------------------------------------------------------------------
-- 1.1 Clientes
update public.clientes c
set tenant_id = coalesce(p.tenant_id, t.id)
from public.profiles p
left join public.tenants t on t.owner_id = p.user_id
where c.tenant_id is null
  and c.user_id = p.user_id;

-- 1.2 Citas
update public.citas c
set tenant_id = coalesce(p.tenant_id, t.id)
from public.profiles p
left join public.tenants t on t.owner_id = p.user_id
where c.tenant_id is null
  and c.user_id = p.user_id;

-- 1.3 Finanzas
update public.finanzas f
set tenant_id = coalesce(p.tenant_id, t.id)
from public.profiles p
left join public.tenants t on t.owner_id = p.user_id
where f.tenant_id is null
  and f.user_id = p.user_id;

-- 1.4 Facturas
update public.facturas f
set tenant_id = coalesce(p.tenant_id, t.id)
from public.profiles p
left join public.tenants t on t.owner_id = p.user_id
where f.tenant_id is null
  and f.user_id = p.user_id;

-- 1.5 (Defensivo) Cualquier fila aún NULL se asigna al tenant del owner de
--     su user_id. Si todavía quedase algo, el listado de control al final
--     del script lo detectará y fallará con raise.
do $$
declare r record;
begin
  for r in
    select 'clientes'  as tname, id, user_id from public.clientes  where tenant_id is null
    union all
    select 'citas'     as tname, id, user_id from public.citas     where tenant_id is null
    union all
    select 'finanzas'  as tname, id, user_id from public.finanzas  where tenant_id is null
    union all
    select 'facturas'  as tname, id, user_id from public.facturas  where tenant_id is null
  loop
    update public.clientes  set tenant_id = t.id from public.tenants t where t.owner_id = r.user_id and public.clientes.id  = r.id;
    update public.citas     set tenant_id = t.id from public.tenants t where t.owner_id = r.user_id and public.citas.id     = r.id;
    update public.finanzas  set tenant_id = t.id from public.tenants t where t.owner_id = r.user_id and public.finanzas.id  = r.id;
    update public.facturas  set tenant_id = t.id from public.tenants t where t.owner_id = r.user_id and public.facturas.id  = r.id;
  end loop;
end $$;

-- ----------------------------------------------------------------------------
-- 2. DROP de políticas legacy (basadas en user_id)
-- ----------------------------------------------------------------------------
-- La 005 intentó dropear con nombres sin sufijo _own; las que quedaron
-- vivas se eliminan aquí. Si no existieran, drop policy if exists no falla.
do $$
declare tname text;
begin
  for tname in select unnest(array['clientes','citas','finanzas','facturas','factura_lineas']) loop
    execute format('drop policy if exists %1$s_select_own on public.%1$s;', tname);
    execute format('drop policy if exists %1$s_insert_own on public.%1$s;', tname);
    execute format('drop policy if exists %1$s_update_own on public.%1$s;', tname);
    execute format('drop policy if exists %1$s_delete_own on public.%1$s;', tname);
  end loop;
end $$;

-- ----------------------------------------------------------------------------
-- 3. Numeración de facturas por tenant
-- ----------------------------------------------------------------------------
-- 3.1 Quitar la UNIQUE vieja (user_id, numero) si existe
do $$
begin
  if exists (
    select 1 from pg_constraint
    where conname = 'facturas_user_id_numero_key'
      and conrelid = 'public.facturas'::regclass
  ) then
    alter table public.facturas drop constraint facturas_user_id_numero_key;
  end if;
end $$;

-- 3.2 Asegurar la nueva UNIQUE (tenant_id, numero)
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'facturas_tenant_id_numero_key'
      and conrelid = 'public.facturas'::regclass
  ) then
    alter table public.facturas
      add constraint facturas_tenant_id_numero_key unique (tenant_id, numero);
  end if;
end $$;

-- 3.3 Función atómica para asignar el siguiente número
create or replace function public.next_factura_numero(p_tenant uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  -- Bloquea la fila del tenant para serializar numeraciones concurrentes.
  perform 1 from public.tenants where id = p_tenant for update;
  if not found then
    raise exception 'TENANT_NOT_FOUND';
  end if;

  select count(*) into v_count
    from public.facturas where tenant_id = p_tenant;
  return 'FAC-' || lpad((v_count + 1)::text, 5, '0');
end;
$$;

grant execute on function public.next_factura_numero(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- 4. VALIDACIÓN POST-MIGRACIÓN
-- ----------------------------------------------------------------------------
do $$
declare leftovers int;
begin
  select (
    (select count(*) from public.clientes  where tenant_id is null) +
    (select count(*) from public.citas     where tenant_id is null) +
    (select count(*) from public.finanzas  where tenant_id is null) +
    (select count(*) from public.facturas  where tenant_id is null)
  ) into leftovers;
  if leftovers > 0 then
    raise exception 'MIGRATION_006_BACKFILL_INCOMPLETE: quedan % filas sin tenant_id. Revisa user_id en profiles y tenants.', leftovers;
  end if;
end $$;

-- =============================================================================
-- FIN migración 006
-- =============================================================================
