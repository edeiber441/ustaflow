-- =============================================================================
-- UstaFlow — Migración 007: Rate-limit del booking público
-- =============================================================================
-- OBJETIVO:
--   Limitar los intentos de reserva por (token, IP) en una ventana móvil.
--   Una visitante (sin login) hace POST al action /reservar/[token]. Si en
--   los últimos X minutos acumuló más de Y intentos, se rechaza.
--
--   007 NO depende de 006 — puede ejecutarse en cualquier momento.
-- =============================================================================

create table if not exists public.booking_attempts (
  id          bigserial primary key,
  token       uuid not null,
  ip          text not null,
  created_at  timestamptz not null default now()
);
create index if not exists idx_booking_attempts_token_ip_time
  on public.booking_attempts (token, ip, created_at desc);

-- Limpieza periódica: la propia app puede llamar este RPC para podar.
create or replace function public.booking_attempts_purge(p_max_age_min int default 60)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deleted int;
begin
  delete from public.booking_attempts
  where created_at < now() - make_interval(mins => p_max_age_min);
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;
grant execute on function public.booking_attempts_purge(int) to anon, authenticated;

-- Comprueba si una IP/token está bloqueada en los últimos N minutos.
-- Devuelve true si count >= p_max. SECURITY DEFINER para evitar trampas con
-- policies de RLS (la tabla está cerrada a usuarios anónimos).
create or replace function public.booking_attempts_exceeded(
  p_token uuid,
  p_ip text,
  p_window_min int default 10,
  p_max int default 5
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select count(*) >= p_max
  from public.booking_attempts
  where token = p_token
    and ip = p_ip
    and created_at > now() - make_interval(mins => p_window_min);
$$;
grant execute on function public.booking_attempts_exceeded(uuid, text, int, int)
  to anon, authenticated;

-- Registra un intento (lo llama la app después de validar/zod, antes de
-- tocar la DB real). SECURITY DEFINER para bypassear RLS de anon.
create or replace function public.booking_attempts_log(p_token uuid, p_ip text)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.booking_attempts (token, ip) values (p_token, p_ip);
$$;
grant execute on function public.booking_attempts_log(uuid, text)
  to anon, authenticated;

-- La tabla es de sistema: nadie la lee/escribe directamente desde la app.
-- Las policies quedan cerradas (deny-by-default) y solo los SECURITY DEFINER
-- pueden tocarla.
alter table public.booking_attempts enable row level security;

-- =============================================================================
-- FIN migración 007
-- =============================================================================
