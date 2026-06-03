-- =============================================================================
-- UstaFlow — Migración 004: Link público de reserva
-- =============================================================================
-- Agrega la columna public_booking_token a profiles.
-- Cada usuario (cada negocio) tiene un token único que sirve para
-- identificar el link público /reservar/[token] sin requerir login.
-- Idempotente.
-- =============================================================================

-- ----------------------------------------------------------------------------
-- 1. Columna
-- ----------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'profiles'
      and column_name = 'public_booking_token'
  ) then
    alter table public.profiles
      add column public_booking_token uuid
        unique
        default gen_random_uuid();
  end if;
end $$;

comment on column public.profiles.public_booking_token is
  'Token único para el link público de reservas /reservar/[token]';

-- ----------------------------------------------------------------------------
-- 2. Backfill: asegura que todos los perfiles tengan token
-- ----------------------------------------------------------------------------
update public.profiles
set public_booking_token = gen_random_uuid()
where public_booking_token is null;

-- ----------------------------------------------------------------------------
-- 3. Política de lectura pública
-- ----------------------------------------------------------------------------
-- El endpoint /reservar/[token] necesita poder leer el perfil asociado
-- al token. Creamos una policy de SELECT que permite leer solo la fila
-- cuyo token coincida con el valor pasado. Como no podemos pasar parámetros
-- a la policy desde SQL, abrimos la lectura a cualquier visitante pero
-- exponemos un helper SECURITY DEFINER que valida la combinación.
-- ----------------------------------------------------------------------------
create or replace function public.get_business_by_booking_token(p_token uuid)
returns table (
  user_id uuid,
  business_name text
)
language sql
security definer
set search_path = public
stable
as $$
  select user_id, business_name
  from public.profiles
  where public_booking_token = p_token
  limit 1;
$$;

-- El ejecutor debe ser anon (visitantes sin login)
grant execute on function public.get_business_by_booking_token(uuid) to anon, authenticated;

-- =============================================================================
-- Verifica:
--   select email, p.business_name, p.public_booking_token
--   from auth.users u
--   left join public.profiles p on p.user_id = u.id
--   limit 5;
-- =============================================================================
