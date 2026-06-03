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

## Próximos pasos

- [ ] Paso 1 — Login y Registro con Supabase
- [ ] Paso 2 — Gestión de Clientes + export CSV
- [ ] Paso 3 — Calendario de Citas (vista semanal)
- [ ] Paso 4 — Módulo de Finanzas
- [ ] Paso 5 — Facturación básica
