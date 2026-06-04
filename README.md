# UstaFlow

Plataforma de gestión para pequeños negocios y emprendedores. Diseño limpio, enfoque en el usuario final.

## Stack

- **Next.js 16** (App Router, TypeScript)
- **Tailwind CSS v4**
- **shadcn/ui** (estilo `radix-vega`, basado en Radix UI)
- **Lucide React** (íconos)
- **Supabase** (auth + base de datos)
- **react-hook-form** + **zod** (formularios y validación)
- **date-fns** (fechas, vista semanal custom)

## Estructura

```
src/
├── app/
│   ├── (auth)/                # Rutas públicas (login, register)
│   ├── (dashboard)/           # Rutas privadas (panel)
│   │   ├── clients/
│   │   ├── calendar/
│   │   ├── finances/
│   │   └── invoices/
│   ├── auth/callback/         # Callback de Supabase
│   ├── globals.css
│   └── layout.tsx
├── components/
│   ├── ui/                    # Componentes shadcn
│   ├── layout/                # Sidebar, Header
│   └── shared/                # PageHeader, etc.
├── lib/
│   ├── supabase/              # Cliente y servidor de Supabase
│   ├── validators/            # Esquemas zod
│   └── utils.ts
├── types/
│   └── database.ts            # Tipos de Supabase
└── middleware.ts              # Refresh de sesión y auth guard
```

## Requisitos

- Node.js 20 LTS (se recomienda [nvm](https://github.com/nvm-sh/nvm))
- Un proyecto en [Supabase](https://supabase.com)

## Configuración inicial

1. Clona el repositorio y entra al directorio.
2. Instala dependencias:
   ```bash
   npm install
   ```
3. Copia las variables de entorno y rellénalas con tus credenciales:
   ```bash
   cp .env.local.example .env.local
   ```
4. Levanta el servidor de desarrollo:
   ```bash
   npm run dev
   ```
5. Abre [http://localhost:3000](http://localhost:3000).

## Scripts

| Comando        | Descripción                       |
| -------------- | --------------------------------- |
| `npm run dev`  | Servidor de desarrollo            |
| `npm run build`| Build de producción               |
| `npm run start`| Servidor de producción            |
| `npm run lint` | Linter (ESLint)                    |

## Migraciones de base de datos

Las migraciones SQL viven en `supabase/migrations/`. Se numeran incrementalmente (`001_…`, `002_…`, etc.) y son **idempotentes** (se pueden re-ejecutar).

Para aplicarlas en Supabase:

1. Abre el SQL Editor en tu proyecto: <https://supabase.com/dashboard/project/_/sql>
2. Copia y pega el contenido de cada migración **en orden** (de menor a mayor), o usa el CLI:
   ```bash
   npx supabase db push   # si tienes el proyecto linkeado
   ```

> **Importante:** las migraciones `005_multitenant_rbac.sql` y `006_tenant_consolidation.sql`
> son las que sientan las bases de multi-tenant + RLS. Debes ejecutarlas **antes** de usar
> la app en serio. La `010_inventory_categories.sql` añade categorías al inventario.

## Deploy en Vercel

La forma más rápida de desplegar UstaFlow es con Vercel (recomendado por el equipo de Next.js).

### Opción 1 — Desde la web de Vercel

1. Ve a <https://vercel.com/new> e importa el repo `edeiber441/ustaflow-1`.
2. Vercel detectará que es Next.js automáticamente. **No necesitas** `vercel.json`.
3. En **Environment Variables**, añade las mismas que tienes en `.env.local`:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (marca solo Production + Preview sensibles — **nunca** Development público)
   - `NEXT_PUBLIC_APP_URL` (opcional; si pones tu dominio custom, ej. `https://ustaflow.vercel.app`)
4. Click **Deploy**. Vercel compilará y publicará.

### Opción 2 — Desde la CLI

```bash
npm i -g vercel
vercel login
vercel link
vercel env add NEXT_PUBLIC_SUPABASE_URL
vercel env add NEXT_PUBLIC_SUPABASE_ANON_KEY
vercel env add SUPABASE_SERVICE_ROLE_KEY
vercel deploy --prod
```

### Configuración en Supabase para producción

Después del primer deploy, vuelve al dashboard de Supabase:

1. **Authentication → URL Configuration**:
   - `Site URL`: `https://<tu-dominio>.vercel.app`
   - `Redirect URLs`: añade `https://<tu-dominio>.vercel.app/auth/callback`
2. **Storage → branding** (si usas logos de tenant): el bucket `branding` se crea con la migración 009.
3. Si vas a usar SMTP para "Restablecer contraseña por email" en producción, configura un proveedor en **Project Settings → Auth → SMTP**.

### Dominio custom (opcional)

1. En Vercel: **Settings → Domains → Add**.
2. Sigue las instrucciones de DNS (Vercel te las da).
3. Vuelve a Supabase y actualiza `Site URL` y `Redirect URLs` con el dominio nuevo.

### Checklist pre-deploy

- [x] `npm run build` pasa sin errores (22 rutas).
- [x] `npm run lint` limpio.
- [x] `.env.local` **NO** está en el repo (`.gitignore` lo excluye).
- [x] Migraciones SQL 001–010 ejecutadas en Supabase.
- [x] Variables de entorno configuradas en Vercel.
- [ ] (Opcional) Dominio custom + DNS.
