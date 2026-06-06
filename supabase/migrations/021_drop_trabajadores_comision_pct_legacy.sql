-- ----------------------------------------------------------------------------
-- 021_drop_trabajadores_comision_pct_legacy.sql
-- El campo `trabajadores.comision_pct` era la comisión única de la v1.
-- En la migración 008 se introdujeron los campos diferenciados
-- `comision_pct_servicio` + `comision_pct_producto` y se actualizó la vista
-- `v_comisiones` para usarlos. El campo legacy se conservó por compat y se
-- sincronizaba automáticamente en `normalizeTrabajador`, pero ya no es
-- fuente de verdad y solo se usaba en el export CSV (que se va a actualizar
-- a `comision_pct_servicio`, mismo valor).
-- ----------------------------------------------------------------------------

-- 1. Comentario de deprecación explícito
comment on column public.trabajadores.comision_pct is
  'DEPRECATED. Usar comision_pct_servicio + comision_pct_producto. Se eliminará en una migración posterior.';

-- 2. DROP COLUMN (idempotente: si la columna no existe, no hace nada)
do $$
begin
  if exists (
    select 1
      from information_schema.columns
     where table_schema = 'public'
       and table_name = 'trabajadores'
       and column_name = 'comision_pct'
  ) then
    alter table public.trabajadores drop column comision_pct;
  end if;
end $$;
