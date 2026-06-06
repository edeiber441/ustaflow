-- 026_rpc_whatsapp_number.sql
-- ============================================================================
-- Añade `whatsapp_number` al return de `get_business_by_booking_token` para
-- que el form público de booking pueda construir el wa.me/{owner}?text=...
-- sin un round-trip extra a la DB.
--
-- Contexto:
--   Cuando un cliente agenda por el link público, le ofrecemos enviarle
--   un WhatsApp al Owner con el resumen de la reserva. Para construir el
--   link necesitamos el número del Owner (columna `tenants.whatsapp_number`,
--   añadida en la migración 024).
--
-- El RPC es security definer + stable + ejecutado por `anon`, así que la
-- columna se filtra aquí mismo: solo devolvemos el número si el tenant
-- está activo (is_active) y la membresía no está vencida. Mismas reglas
-- que ya se chequean server-side en el booking action.
-- ============================================================================

drop function if exists public.get_business_by_booking_token(uuid);

create or replace function public.get_business_by_booking_token(p_token uuid)
returns table (
  tenant_id uuid,
  business_name text,
  allow_double_booking boolean,
  is_active boolean,
  membership_end_date date,
  whatsapp_number text
)
language sql security definer set search_path = public stable as $$
  select
    id,
    business_name,
    allow_double_booking,
    is_active,
    membership_end_date,
    whatsapp_number
  from public.tenants
  where public_booking_token = p_token
    and is_active = true
    and (membership_end_date is null or membership_end_date >= current_date)
  limit 1;
$$;

grant execute on function public.get_business_by_booking_token(uuid) to anon, authenticated;
