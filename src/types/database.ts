export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

// ----------------------------------------------------------------------------
// Enums
// ----------------------------------------------------------------------------
export type AppRole = "superadmin" | "owner" | "worker"
export type LineaTipo = "producto" | "servicio" | "manual"
/** Estados de factura (post migración 008): solo 3 opciones. */
export type EstadoFactura = "emitida" | "pagada" | "no_pagada"

// ----------------------------------------------------------------------------
// Tenant (el negocio / organización)
// ----------------------------------------------------------------------------
export type BrandColorPreset =
  | "default"
  | "azul"
  | "rosa"
  | "verde"
  | "cyan"
  | "morado"
  | "rojo"

export type Tenant = {
  id: string
  owner_id: string
  business_name: string | null
  membership_start_date: string
  membership_end_date: string | null
  membership_period: string | null
  is_active: boolean
  notes: string | null
  public_booking_token: string | null
  allow_double_booking: boolean
  // Branding (migración 009)
  logo_url: string | null
  brand_color: BrandColorPreset | null
  owner_display_name: string | null
  // Datos fiscales del emisor (migración 012) — requeridos por la DIAN
  nit: string | null
  dv: string | null
  // Documento del dueño / representante legal (migración 022) — opcional.
  // Se muestra en la factura impresa como fallback cuando `nit` no está
  // configurado (persona natural sin NIT propio).
  owner_document_type: DocumentType | null
  owner_document_number: string | null
  // WhatsApp del Owner (migración 024) — formato internacional SIN "+"
  // (ej: 573001234567). Sirve para abrir wa.me/{n}?text=... desde la
  // campanita de notificaciones cuando un cliente agenda una cita.
  whatsapp_number: string | null
  // Proveedor tecnológico (Factus) — modelo "Trae tu propia llave" (BYOK)
  // Credenciales OAuth2 (migración 018). Todos opcionales: null = no
  // configurado todavía. Se guardan como texto plano por simplicidad
  // (el acceso está protegido por RLS: solo el Owner/SuperAdmin del
  // tenant puede leer/actualizar su fila de `tenants`).
  factus_username: string | null
  factus_password: string | null
  factus_client_id: string | null
  factus_client_secret: string | null
  // Rango de numeración / Resolución DIAN (migración 019). Requerido por
  // POST /v2/bills/validate. null = aún no configurado.
  factus_numbering_range_id: number | null
  // Caché de tokens OAuth2 (migración 018). El cliente de Factus renueva
  // automáticamente cuando `factus_token_expires_at` ya pasó.
  factus_access_token: string | null
  factus_refresh_token: string | null
  factus_token_expires_at: string | null
  // Catálogo público (migración 028). Si es true, la página
  // `/catalogo/{slug}` muestra los productos activos y el Owner
  // puede recibir pedidos por WhatsApp desde allí.
  catalogo_publico: boolean
  // Slug legible URL-safe derivado de `business_name` por trigger
  // (migración 028). El catálogo se sirve en `/catalogo/{slug}`.
  catalogo_slug: string | null
  created_at: string
  updated_at: string
}

// ----------------------------------------------------------------------------
// Profile (identidad del usuario dentro de un tenant)
// ----------------------------------------------------------------------------
export type Profile = {
  id: string
  user_id: string
  // Legacy — mantenidos en la transición; tras limpieza 006 ya no se leerán
  business_name: string | null
  membership_start_date: string
  membership_end_date: string | null
  membership_period: string | null
  is_active: boolean
  notes: string | null
  public_booking_token: string | null
  // Nuevos
  tenant_id: string | null
  role: AppRole
  full_name: string | null
  module_permissions: ModulePermissions
  created_at: string
  updated_at: string
}

/** Permisos por módulo del tenant. Owner = todos true; Worker = subset. */
export type ModulePermissions = {
  clientes?: boolean
  calendar?: boolean
  finances?: boolean
  invoices?: boolean
  inventory?: boolean
  services?: boolean
  workers?: boolean
  commissions?: boolean
}

export const DEFAULT_OWNER_PERMISSIONS: Required<ModulePermissions> = {
  clientes: true,
  calendar: true,
  finances: true,
  invoices: true,
  inventory: true,
  services: true,
  workers: true,
  commissions: true,
}

// ----------------------------------------------------------------------------
// Cliente, Cita, Movimiento, Factura, FacturaLinea  (extendidos con tenant_id)
// ----------------------------------------------------------------------------
/** Tipos de documento soportados para facturación DIAN. */
export type DocumentType = "CC" | "NIT" | "CE" | "TI" | "PP" | "RC" | "DE"

export const DOCUMENT_TYPE_OPTIONS: { value: DocumentType; label: string }[] = [
  { value: "CC", label: "Cédula de ciudadanía (CC)" },
  { value: "NIT", label: "NIT" },
  { value: "CE", label: "Cédula de extranjería (CE)" },
  { value: "TI", label: "Tarjeta de identidad (TI)" },
  { value: "PP", label: "Pasaporte (PP)" },
  { value: "RC", label: "Registro civil (RC)" },
  { value: "DE", label: "Documento de extranjero (DE)" },
]

export type Cliente = {
  id: string
  user_id: string
  tenant_id: string | null
  nombre: string
  email: string | null
  telefono: string | null
  notas: string | null
  // Campos DIAN (migración 011)
  document_type: DocumentType | null
  document_number: string | null
  address: string | null
  city: string | null
  // Campos DIAN adicionales (migración 016)
  dv: string | null
  regime_code: string | null
  tax_code: string
  postal_code: string | null
  country_code: string
  department_code: string | null
  created_at: string
  updated_at: string
  /** Soft delete. NULL = activo; con timestamp = archivado (migración 023). */
  deleted_at: string | null
}

export type Cita = {
  id: string
  user_id: string
  tenant_id: string | null
  cliente_id: string | null
  trabajador_id: string | null
  servicio_id: string | null
  fecha_hora_inicio: string
  fecha_hora_fin: string
  estado: "agendada" | "completada" | "cancelada" | "no_asistio"
  titulo: string | null
  notas: string | null
  created_at: string
  updated_at: string
}

/**
 * Notificación in-app mostrada en la campanita del header (migración 024).
 *
 * - `type` agrupa por origen ('appointment_created' | 'appointment_canceled' | ...).
 * - `metadata` guarda los datos extra (citaId, clienteTelefono, etc.) para que
 *   el cliente pueda construir el wa.me link sin un round-trip al server.
 * - `read_at` null = no leída. El badge del bell cuenta `read_at IS NULL`.
 */
export type Notificacion = {
  id: string
  tenant_id: string
  type: string
  title: string
  body: string | null
  link: string | null
  metadata: Record<string, unknown>
  read_at: string | null
  created_at: string
}

/** Tipos conocidos de notificación (extensibles en el futuro). */
export const NOTIFICATION_TYPES = {
  APPOINTMENT_CREATED: "appointment_created",
  APPOINTMENT_CANCELED: "appointment_canceled",
} as const

export type Movimiento = {
  id: string
  user_id: string
  tenant_id: string | null
  tipo: "ingreso" | "gasto"
  monto: number
  fecha: string
  descripcion: string | null
  /** Solo aplica a gastos: producto al que se le suma stock al registrar. */
  producto_id: string | null
  /**
   * Snapshot del nombre del producto al momento de registrar el gasto.
   * Permite mostrar el nombre en la UI aunque el producto haya sido
   * borrado del inventario (FK `producto_id` queda NULL vía `ON DELETE
   * SET NULL`). Ver migración 027.
   */
  producto_nombre: string | null
  /** Solo aplica a gastos: unidades que se suman al stock del producto. */
  cantidad: number
  /**
   * Procedencia del movimiento. 'manual' = creado por el usuario; 'factura' =
   * generado automáticamente al pagar una factura; 'inicial' = saldo inicial
   * del tenant. Reemplaza la detección por prefijo "AUTO:" en la descripción.
   */
  origen: "manual" | "factura" | "inicial" | null
  /** Cuando origen='factura', referencia a la factura que lo originó. */
  factura_id: string | null
  created_at: string
  updated_at: string
}

/** Estado del envío a la DIAN. */
export type DianStatus = "no_enviada" | "enviada" | "rechazada"

export const DIAN_STATUS_LABEL: Record<DianStatus, string> = {
  no_enviada: "No enviada",
  enviada: "Enviada",
  rechazada: "Rechazada",
}

export type Factura = {
  id: string
  user_id: string
  tenant_id: string | null
  cliente_id: string | null
  numero: string
  fecha_emision: string
  estado: EstadoFactura
  subtotal: number
  total: number
  notas: string | null
  // Campos DIAN (migración 011)
  dian_status: DianStatus
  dian_cufe: string | null
  dian_pdf_url: string | null
  // true = factura interna del negocio; no se envía a la DIAN (migración 015)
  dian_excluded: boolean
  created_at: string
  updated_at: string
  /** Soft delete. NULL = activa; con timestamp = archivada (migración 023). */
  deleted_at: string | null
}

export type FacturaLinea = {
  id: string
  factura_id: string
  tipo: LineaTipo
  producto_id: string | null
  servicio_id: string | null
  trabajador_id: string | null
  descripcion: string
  cantidad: number
  precio_unitario: number
  subtotal: number
  orden: number
  // Campos DIAN por línea (migración 016)
  unit_code: string
  tax_code: string
  tax_percentage: number
  discount_pct: number
  created_at: string
}

// ----------------------------------------------------------------------------
// Nuevas tablas de módulos
// ----------------------------------------------------------------------------
export type Servicio = {
  id: string
  tenant_id: string
  nombre: string
  precio: number
  duracion_min: number | null
  descripcion: string | null
  activo: boolean
  created_at: string
  updated_at: string
}

export type Producto = {
  id: string
  tenant_id: string
  nombre: string
  sku: string | null
  precio: number
  stock: number
  descripcion: string | null
  activo: boolean
  /** Migración 010: categoría a la que pertenece el producto. */
  category_id: string | null
  /** Migración 028: URL pública de la imagen del producto en
   *  Supabase Storage bucket `productos/<tenantId>/...`. NULL = sin
   *  imagen (la tarjeta mostrará un placeholder). */
  imagen_url: string | null
  created_at: string
  updated_at: string
}

/** Categoría de inventario (migración 010). Una por tenant, color libre hex. */
export type InventarioCategoria = {
  id: string
  tenant_id: string
  nombre: string
  /** Hex `#rrggbb`. */
  color: string
  descripcion: string | null
  created_at: string
  updated_at: string
}

export type Trabajador = {
  id: string
  tenant_id: string
  user_id: string | null
  nombre: string
  email: string | null
  telefono: string | null
  /** % de comisión sobre líneas de tipo servicio. */
  comision_pct_servicio: number
  /** % de comisión sobre líneas de tipo producto. */
  comision_pct_producto: number
  activo: boolean
  created_at: string
  updated_at: string
}

// ----------------------------------------------------------------------------
// Vista de comisiones (security_invoker — respeta RLS del usuario)
// ----------------------------------------------------------------------------
export type ComisionRow = {
  linea_id: string
  tenant_id: string
  factura_id: string
  numero: string
  fecha: string
  estado_factura: EstadoFactura
  trabajador_id: string
  trabajador: string
  linea_tipo: LineaTipo
  monto_servicio: number
  precio_unitario: number
  cantidad: number
  comision_pct_servicio: number
  comision_pct_producto: number
  comision: number
}

// ----------------------------------------------------------------------------
// Forma que devuelve la sesión de usuario (server-side)
// ----------------------------------------------------------------------------
export type SessionInfo = {
  userId: string
  email: string | null
  tenantId: string | null
  role: AppRole
  isSuperAdmin: boolean
  permissions: Required<ModulePermissions>
}

// ----------------------------------------------------------------------------
// Database shape (mínimo para tipar las llamadas a Supabase)
// ----------------------------------------------------------------------------
type InsertShape<T, Extra extends object = object> = Omit<
  T,
  "id" | "created_at" | "updated_at"
> &
  Extra & {
    id?: string
    created_at?: string
    updated_at?: string
  }

/**
 * `InsertShape` con todos los campos opcionales (preservando los tipos
 * originales, sin convertir a `undefined` plano). Usado para tablas donde
 * el `Row` ya tiene columnas que en la DB son nullable (ej. tenant_id
 * tras backfill) y/o que se añadirán de forma gradual en fases
 * posteriores del plan. Esto evita que las fases iniciales rompan el
 * typecheck de los `.insert()` legacy que aún no inyectan `tenant_id` /
 * `trabajador_id` / etc.
 */
type PartialInsert<T, Extra extends object = object> = {
  [K in keyof InsertShape<T, Extra>]?: InsertShape<T, Extra>[K]
}

export type Database = {
  public: {
    Tables: {
      tenants: {
        Row: Tenant
        Insert: InsertShape<Tenant, { owner_id: string }>
        Update: Partial<Tenant>
        Relationships: []
      }
      profiles: {
        Row: Profile
        Insert: PartialInsert<Profile> & { user_id: string }
        Update: Partial<Profile>
        Relationships: []
      }
      clientes: {
        Row: Cliente
        Insert: PartialInsert<Cliente>
        Update: Partial<Cliente>
        Relationships: []
      }
      citas: {
        Row: Cita
        Insert: PartialInsert<Cita>
        Update: Partial<Cita>
        Relationships: []
      }
      finanzas: {
        Row: Movimiento
        Insert: PartialInsert<Movimiento>
        Update: Partial<Movimiento>
        Relationships: []
      }
      facturas: {
        Row: Factura
        Insert: PartialInsert<Factura>
        Update: Partial<Factura>
        Relationships: []
      }
      factura_lineas: {
        Row: FacturaLinea
        Insert: Partial<Omit<FacturaLinea, "id" | "created_at">> & {
          id?: string
          created_at?: string
        }
        Update: Partial<FacturaLinea>
        Relationships: []
      }
      servicios: {
        Row: Servicio
        Insert: InsertShape<Servicio>
        Update: Partial<Servicio>
        Relationships: []
      }
      productos: {
        Row: Producto
        Insert: PartialInsert<Producto>
        Update: Partial<Producto>
        Relationships: []
      }
      inventory_categories: {
        Row: InventarioCategoria
        Insert: InsertShape<InventarioCategoria>
        Update: Partial<InventarioCategoria>
        Relationships: []
      }
      trabajadores: {
        Row: Trabajador
        Insert: PartialInsert<Trabajador>
        Update: Partial<Trabajador>
        Relationships: []
      }
      notificaciones: {
        Row: Notificacion
        Insert: Omit<Notificacion, "id" | "created_at" | "read_at"> & {
          id?: string
          created_at?: string
          read_at?: string | null
        }
        Update: Partial<Notificacion>
        Relationships: []
      }
    }
    Views: {
      v_comisiones: {
        Row: ComisionRow
        Relationships: []
      }
    }
    Functions: {
      get_business_by_booking_token: {
        Args: { p_token: string }
        Returns: {
          tenant_id: string
          business_name: string | null
          allow_double_booking: boolean
          is_active: boolean
          membership_end_date: string | null
        }[]
      }
      get_public_services: {
        Args: { p_token: string }
        Returns: {
          id: string
          nombre: string
          precio: number
          duracion_min: number | null
        }[]
      }
      get_public_workers: {
        Args: { p_token: string }
        Returns: {
          id: string
          nombre: string
        }[]
      }
      next_factura_numero: {
        Args: { p_tenant: string }
        Returns: string
      }
      booking_attempts_exceeded: {
        Args: {
          p_token: string
          p_ip: string
          p_window_min?: number
          p_max?: number
        }
        Returns: boolean
      }
      booking_attempts_log: {
        Args: { p_token: string; p_ip: string }
        Returns: void
      }
      booking_attempts_purge: {
        Args: { p_max_age_min?: number }
        Returns: number
      }
    }
    Enums: {
      app_role: AppRole
      linea_tipo: LineaTipo
      estado_cita: "agendada" | "completada" | "cancelada" | "no_asistio"
      tipo_movimiento: "ingreso" | "gasto"
      estado_factura: EstadoFactura
    }
    CompositeTypes: { [_ in never]: never }
  }
}
