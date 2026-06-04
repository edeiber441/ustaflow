# Migraciones SQL de Supabase

## Aplicar 006 — Consolidación multi-tenant (CRÍTICA)

Esta migración:
1. Rellena `tenant_id` en `clientes`, `citas`, `finanzas`, `facturas` que quedaron NULL tras la 005 (cubre filas creadas por Workers).
2. Elimina las políticas RLS legacy `*_*_own` (basadas en `user_id`) — causa raíz de los hallazgos C1/C2 de la auditoría.
3. Cambia la numeración de facturas: ahora única por `tenant_id` (no por `user_id`) y expone un RPC atómico `next_factura_numero(p_tenant)`.

**Requisito**: la migración 005 ya debe estar aplicada.

### Vía SQL Editor (recomendado, 1 sola vez)
1. Ir a https://supabase.com/dashboard/project/<tu-proyecto>/sql
2. New query
3. Pegar el contenido de `006_tenant_consolidation.sql`
4. Run

### Vía Supabase CLI (si la tienes instalada)
```bash
supabase db execute --file supabase/migrations/006_tenant_consolidation.sql
```

### Vía psql (si tienes DATABASE_URL)
```bash
psql "$DATABASE_URL" -f supabase/migrations/006_tenant_consolidation.sql
```

### Validación post-006
Ejecutar aparte:
```sql
select count(*) from public.clientes  where tenant_id is null; -- debe ser 0
select count(*) from public.citas     where tenant_id is null; -- debe ser 0
select count(*) from public.finanzas  where tenant_id is null; -- debe ser 0
select count(*) from public.facturas  where tenant_id is null; -- debe ser 0
```

## Aplicar 007 — Rate-limit del booking público (opcional pero recomendado)

Esta migración añade la tabla `booking_attempts` y 3 RPCs:
- `booking_attempts_exceeded(token, ip, window_min, max)` — ¿está bloqueado?
- `booking_attempts_log(token, ip)` — registra un intento.
- `booking_attempts_purge(max_age_min)` — poda la tabla (puede llamarse desde un cron).

**Requisito**: ninguno en particular. Independiente de la 006.

### Vía SQL Editor
1. Ir al SQL Editor de Supabase.
2. New query.
3. Pegar el contenido de `007_booking_rate_limit.sql`.
4. Run.

## Orden de aplicación
1. `005_multitenant_rbac.sql` (ya aplicada).
2. `006_tenant_consolidation.sql` ← siguiente.
3. `007_booking_rate_limit.sql` ← opcional.
