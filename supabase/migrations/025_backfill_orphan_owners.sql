-- 025_backfill_orphan_owners.sql
-- ============================================================================
-- Backfill: crea un tenant para cualquier usuario que tenga profile pero
-- NO tenga tenant (Owner huérfano).
--
-- Por qué existe:
--   Antes de este fix, `createClientUserAction` (admin/actions.ts) creaba
--   el `auth.users` y el `profiles` pero NO creaba un `tenants` ni setea
--   `profiles.tenant_id`. El usuario resultante quedaba en un limbo:
--   - `getSession()` lo trataba como "owner" (fallback role=null → owner).
--   - `getCurrentTenantId()` devolvía null:
--     * `profile.tenant_id` era null.
--     * El fallback `tenants.owner_id = user.id` estaba bloqueado por RLS
--       (la policy `tenants_select` solo permite leer si
--        `id = auth_tenant_id()`, que es null en este caso).
--   - Resultado: al guardar configuración, el Owner veía
--     "No se pudo determinar el negocio asociado a tu cuenta".
--
-- Esta migración arregla a los usuarios existentes en ese estado.
--   1) Para cada profile SIN tenant (o sin tenant row que lo apunte),
--      crea un tenant copiando los datos de la membresía del profile.
--   2) Setea `profiles.tenant_id` apuntando al tenant recién creado
--      (o al tenant que ya existía con owner_id = user_id).
--   3) Setea `profiles.role = 'owner'` SOLO si está en null (no
--      degradamos a un worker existente).
--
-- Se ejecuta con el rol postgres (owner de las tablas), que bypasea RLS.
-- Idempotente: si el usuario ya tiene tenant, no hace nada.
-- ============================================================================

-- 1) Crear tenants faltantes para profiles sin tenant.
insert into public.tenants
  (owner_id, business_name, membership_start_date, membership_end_date,
   membership_period, is_active, notes, public_booking_token)
select
  p.user_id,
  p.business_name,
  p.membership_start_date,
  p.membership_end_date,
  p.membership_period,
  coalesce(p.is_active, true),
  p.notes,
  coalesce(p.public_booking_token, gen_random_uuid())
from public.profiles p
left join public.tenants t on t.owner_id = p.user_id
where t.id is null;

-- 2) Linkear profiles huérfanos con su tenant y setear role=owner si está null.
update public.profiles p
set tenant_id = t.id,
    role = coalesce(p.role, 'owner')
from public.tenants t
where t.owner_id = p.user_id
  and p.tenant_id is distinct from t.id;
