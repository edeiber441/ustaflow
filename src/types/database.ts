export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Cliente = {
  id: string
  user_id: string
  nombre: string
  email: string | null
  telefono: string | null
  notas: string | null
  created_at: string
  updated_at: string
}

export type Cita = {
  id: string
  user_id: string
  cliente_id: string | null
  fecha_hora_inicio: string
  fecha_hora_fin: string
  estado: "agendada" | "completada" | "cancelada" | "no_asistio"
  created_at: string
  updated_at: string
}

export type Movimiento = {
  id: string
  user_id: string
  tipo: "ingreso" | "gasto"
  monto: number
  fecha: string
  descripcion: string | null
  created_at: string
  updated_at: string
}

export type EstadoFactura = "borrador" | "emitida" | "pagada" | "vencida" | "anulada"

export type Factura = {
  id: string
  user_id: string
  cliente_id: string | null
  numero: string
  fecha_emision: string
  fecha_vencimiento: string | null
  estado: EstadoFactura
  subtotal: number
  tasa_impuesto: number
  impuestos: number
  total: number
  notas: string | null
  created_at: string
  updated_at: string
}

export type FacturaLinea = {
  id: string
  factura_id: string
  descripcion: string
  cantidad: number
  precio_unitario: number
  subtotal: number
  orden: number
  created_at: string
}

export type Profile = {
  id: string
  user_id: string
  business_name: string | null
  membership_start_date: string
  membership_end_date: string | null
  membership_period: string | null
  is_active: boolean
  notes: string | null
  public_booking_token: string | null
  created_at: string
  updated_at: string
}

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: Profile
        Insert: Omit<Profile, "id" | "created_at" | "updated_at"> & {
          id?: string
          created_at?: string
          updated_at?: string
        }
        Update: Partial<Profile>
        Relationships: []
      }
      clientes: {
        Row: Cliente
        Insert: Omit<Cliente, "id" | "created_at" | "updated_at"> & {
          id?: string
          created_at?: string
          updated_at?: string
        }
        Update: Partial<Cliente>
        Relationships: []
      }
      citas: {
        Row: Cita
        Insert: Omit<Cita, "id" | "created_at" | "updated_at"> & {
          id?: string
          created_at?: string
          updated_at?: string
        }
        Update: Partial<Cita>
        Relationships: []
      }
      finanzas: {
        Row: Movimiento
        Insert: Omit<Movimiento, "id" | "created_at" | "updated_at"> & {
          id?: string
          created_at?: string
          updated_at?: string
        }
        Update: Partial<Movimiento>
        Relationships: []
      }
      facturas: {
        Row: Factura
        Insert: Omit<Factura, "id" | "created_at" | "updated_at"> & {
          id?: string
          created_at?: string
          updated_at?: string
        }
        Update: Partial<Factura>
        Relationships: []
      }
      factura_lineas: {
        Row: FacturaLinea
        Insert: Omit<FacturaLinea, "id" | "created_at"> & {
          id?: string
          created_at?: string
        }
        Update: Partial<FacturaLinea>
        Relationships: []
      }
    }
    Views: { [_ in never]: never }
    Functions: { [_ in never]: never }
    Enums: {
      estado_cita: "agendada" | "completada" | "cancelada" | "no_asistio"
      tipo_movimiento: "ingreso" | "gasto"
      estado_factura: "borrador" | "emitida" | "pagada" | "vencida" | "anulada"
    }
    CompositeTypes: { [_ in never]: never }
  }
}
