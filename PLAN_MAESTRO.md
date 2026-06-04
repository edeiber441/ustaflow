# UstaFlow → Plan de Remediación + Hoja de Ruta · Bloc de Notas Maestro

> **Propósito de este documento**: Continuar el proyecto en cualquier chat nuevo sin perder contexto. Contiene la auditoría 360° (CPO + UI/UX + Arquitecto), el plan de remediación derivado, y el estado de ejecución.
>
> **Última actualización**: sesión de remediación. Stack: Next.js 16.2.7, Supabase, Tailwind 4, RHF + Zod, Server Actions + RLS.
>
> **Renombrado**: el concepto "Trabajadores" (DB y código interno) ahora se llama **"Colaboradores"** en la UI y en este plan. La tabla SQL sigue siendo `public.trabajadores`.

---

## 0. Veredicto de la auditoría 360°

**El aislamiento entre tenants distintos SÍ se sostiene.** El riesgo real es *intra-tenant* (Owner↔Worker) y de features inertes. Tres hallazgos raíz:

- **C1 — Causa raíz**: las políticas RLS legacy `*_own` (basadas en `user_id`) **nunca se eliminaron**. La migración 005 solo dropeó las políticas `*` sin `_own` → las dos familias conviven con OR. Ficheros: `supabase/schema.sql:116-164` y `supabase/migrations/003_facturas.sql:93-150`.
- **C2 — Los write paths legacy nunca escriben `tenant_id`**: `clients/actions.ts:57-60`, `finances/actions.ts:98-101`, `invoices/actions.ts:124-138`. Resultado: `tenant_id=NULL` en filas de esas 3 tablas, lo que rompe la colaboración Owner↔Worker, debilita el RBAC y deja el export casi vacío.
- **C3+C4 — Inventario no se descuenta y comisiones siempre en cero**: el trigger `factura_lineas_stock` y la vista `v_comisiones` existen, pero el formulario de factura (`invoice-form.tsx`) y el validador (`validators/factura.ts`) no capturan `tipo/producto_id/servicio_id/trabajador_id` en las líneas. Además **no existe la ruta `/commissions`** a pesar de que el módulo está en `permissions.ts:16`.

**No se detectaron fugas de memoria reales.** Sí hay ineficiencia: `getSession()` se invoca varias veces por request; `export.ts` consulta `facturas(id, numero)` dos veces.

---

## 1. Hallazgos completos

### 🔴 CRÍTICOS

| ID | Hallazgo | Archivos |
|---|---|---|
| C1 | Políticas RLS legacy `*_own` no se eliminaron | `supabase/schema.sql:116-164`, `003_facturas.sql:93-150` |
| C2 | Insertan `user_id` pero no `tenant_id` | `clients/actions.ts:57-60`, `finances/actions.ts:98-101`, `invoices/actions.ts:124-138` |
| C2a | Owner↔Worker no se ven entre sí en clientes/finanzas/facturas | derivado de C1+C2 |
| C2b | RBAC evadible para esas 3 tablas (worker lee sus filas por la política legacy) | derivado de C1+C2 |
| C2c | Export XLSX sale incompleto (filtra por `tenant_id`, los NULL no entran) | `export.ts:161,267,284…` |
| C3 | Inventario no se descuenta al facturar (líneas sin `tipo='producto'`) | `invoice-form.tsx:106-111`, `invoices/actions.ts:155-163` |
| C4 | Comisiones siempre en cero + falta página `/commissions` | `validators/factura.ts`, no hay `(dashboard)/commissions/` |
| C5 | Booking público sin rate-limit ni anti-abuso, usa `service_role` | `reservar/[token]/actions.ts:49-180` |
| C6 | Numeración de facturas frágil (count+1, único por user) | `invoices/actions.ts:84-95`, `003_facturas.sql:38` |
| C7 | Membresía vencida no bloquea en servidor (solo banner visual) | `dashboard/layout.tsx:22` |

### ⚫ UX para emprendedores
1. Factura como flujo de poder (selector de tipo por línea) — fusiona con C3/C4.
2. Dashboard "centro de mando" con 4 KPIs B/N + sparklines.
3. Jerarquía por peso tipográfico y espacio, no por color.
4. Empty-states con acción primaria única.
5. Chip de membresía discreto en Header.
6. Estados de feedback (toast/diálogos) ya bien; mantener consistencia.

### 🔷 Expansión estratégica (punto medio)
1. **Panel de Comisiones** (`/commissions`) — la infraestructura ya existe.
2. **Alertas de stock bajo + recordatorios de cita** (bajo costo, alto valor percibido).
3. **Cierre de caja / reporte diario en un clic** reutilizando el motor XLSX.

---

## 2. Plan de remediación (orden estricto)

### Reglas arquitectónicas activas
1. No romper RLS por recursión — usar siempre `auth_*` (ya vigente).
2. `service_role` solo vía `createAdminClient()` (ya vigente).
3. Filtrado de UI por permisos es UX, no seguridad. RLS + `requirePermission` mandan.
4. Editar factura = borrar + reinsertar líneas (compatible con triggers de stock) — vigente.
5. Mantener `PartialInsert` en `database.ts` hasta tener cobertura total — vigente.
6. **Migrar todas las actions a `requirePermission()` + `tenant_id` antes de la 006.**
7. `user_id` se conserva como `creado_por` (auditoría) tras la 006. **(decidido)**
8. Membresía vencida = **modo solo-lectura** (Owner/Worker ven y exportan, no crean/editan/borran). **(decidido)**

### FASE A — Migración 006 (SQL, NO se ejecuta hasta validar Fase B)
**Archivo nuevo**: `supabase/migrations/006_tenant_consolidation.sql` (idempotente).
- Backfill de `tenant_id` desde `profiles.tenant_id` (cubre Workers) con fallback a `tenants.owner_id`.
- `DROP POLICY *own` en las 4 tablas + `factura_lineas`.
- Numeración por tenant: nueva UNIQUE `(tenant_id, numero)`, función `public.next_factura_numero(uuid)` `SECURITY DEFINER` con `select ... for update`.
- Queries de control post-migración que abortan si quedan NULLs.
- **NO se aplica hasta confirmar Fase B en runtime.** El script vive en disco para revisión.

### FASE B — Homologar server actions legacy (en curso)
- `clients/actions.ts`: `requirePermission("clientes")` + insertar `tenant_id`, filtrar por `tenant_id`.
- `finances/actions.ts`: `requirePermission("finances")` + `tenant_id`.
- `invoices/actions.ts`: `requirePermission("invoices")` + `tenant_id`. Numeración vía RPC `next_factura_numero` cuando exista (fallback al método actual hasta la 006).
- `clients/page.tsx`, `finances/page.tsx`, `invoices/page.tsx`: `requirePermission()` en server component.
- Capturar `STOCK:` (P0001) en facturas con mensaje amable (preparado para Fase C).

### FASE C — Facturación tipada (en curso parcial)
- `validators/factura.ts`: `facturaLineaSchema` gana `tipo` (`producto|servicio|manual`) y `productoId?/servicioId?/trabajadorId?` (uuid opcionales). `normalizeFactura` los propaga.
- `invoice-form.tsx`: cada línea con `Select` de tipo. Si producto → selector que auto-rellena precio/descripción. Si servicio → selector de servicio + colaborador. Manual → como hoy.
- `Badge` monocromo por línea (`Prod`/`Serv`).
- `invoices/actions.ts`: propagar los nuevos campos al insert de `factura_lineas`. Capturar error `STOCK:` con mensaje claro.

### FASE D — Página de Comisiones
- Crear `(dashboard)/commissions/page.tsx` y `actions.ts`.
- Lee vista `v_comisiones` (ya existe), agrupada por colaborador y mes.
- Reutilizar `finances/month-toolbar` para el selector de periodo.
- `requirePermission("commissions")` + entrada en `sidebar.tsx` (ya filtra por `hasPermission`).

### FASE E — Endurecimiento booking + membresía
- **Membresía (C7)**: `assertActiveMembership()` server-only. En modo solo-lectura bloquea mutaciones (`requirePermission` lanza si la membresía no permite escribir). Implementado como un envoltorio de `requirePermission` que, si el tenant está vencido, solo permite `select`.
- **Booking (C5)**: rate-limit por IP+token (tabla `booking_attempts` o `unkey`/`upstash` si se prefiere SaaS). Validar fecha futura. Captcha ligero (honeypot).

### FASE F — Rendimiento (parcial en curso)
- `React.cache(getSession)` en `roles.ts` para eliminar queries repetidas a `profiles`.
- `export.ts`: deduplicar la doble consulta `facturas(id, numero)`.
- Paginación diferible en listas grandes.

### FASE G — UX "centro de mando"
- Dashboard con 4 KPIs B/N + sparklines.
- Empty-states con acción.
- Chip de membresía en `Header`.
- Confirmaciones y feedback ya están bien; mantener patrón.

---

## 3. Estado de ejecución

- ✅ **Fase A — Script SQL**: archivo `supabase/migrations/006_tenant_consolidation.sql` creado (NO ejecutado).
- ✅ **Fase B — Actions legacy + guards de página**: `clients`, `finances`, `invoices` migradas a `requirePermission` + `tenant_id`. Captura de `STOCK:` preparada.
- ✅ **Fase C — Validador + normalizador + form**: tipo/producto/servicio/trabajador añadidos al validador, normalizador y al formulario (selector de tipo por línea). El insert en `factura_lineas` propaga los nuevos campos.
- ✅ **Fase F (parcial)**: `getSession` envuelto en `React.cache`. Doble query de `facturas(id, numero)` deduplicada en `export.ts`.
- ⏳ **Fase D — Comisiones**: ruta `/commissions` pendiente (recomendado siguiente).
- ⏳ **Fase E — Membresía + booking**: pendiente (requiere decisiones de hosting/CAPTCHA).
- ⏳ **Fase F (resto)**: paginación en listas grandes.
- ⏳ **Fase G — UX dashboard**: KPIs, empty-states, chip de membresía.

**Validación**: `tsc --noEmit` y `eslint src/` se ejecutan al cierre de cada fase.

---

## 4. Decisiones arquitectónicas confirmadas

| Tema | Decisión |
|---|---|
| Tenant | 1 tenant por negocio, `profiles.tenant_id` + `tenants.owner_id` |
| Identidad | `profiles`: `tenant_id`, `role` (`owner|worker|superadmin`), `module_permissions` (jsonb) |
| SuperAdmin | `app_metadata.is_admin === true` |
| Workers | `trabajadores` con `comision_pct`; login opcional vía `trabajadores.user_id` |
| Aislamiento RLS | `tenant_id = auth_tenant_id() AND auth_can('<modulo>')` |
| Stock | Trigger bloquea (raise) si no hay stock suficiente |
| Comisión | Solo sobre líneas de tipo `servicio` con `trabajador_id` |
| Membresía vencida | **Modo solo-lectura** (decisión de esta sesión) |
| `user_id` legacy | **Conservado como `creado_por`** (decisión de esta sesión) |
| Email de contacto | `purrinmateo999@gmail.com` |

---

## 5. Cómo continuar este proyecto en un chat nuevo

Pega este bloque de inicio:

> Estoy retomando **UstaFlow** según `PLAN_MAESTRO.md` en la raíz del repo. Ya se completó la auditoría 360° y las **Fases A (script SQL), B (actions legacy) y C (validador + form de factura tipada) y F parcial**. Quiero continuar con la **Fase D (página de Comisiones)**. No reescribas el plan; limita los cambios a los archivos necesarios y mantén `tsc --noEmit` + `eslint src/` limpios.
