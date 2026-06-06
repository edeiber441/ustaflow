import "server-only"

import { createClient } from "@/lib/supabase/server"
import { FactusError } from "@/lib/factus/error"
import type { Tenant } from "@/types/database"

/**
 * Cliente HTTP de Factus (Proveedor Tecnológico DIAN).
 *
 * URL base sandbox:  https://api-sandbox.factus.com.co
 * URL base prod:     https://api.factus.com.co
 *
 * Auth:              OAuth2 (grant_type=password). El access_token vence
 *                    a los 10 minutos; lo cacheamos en `tenants` y lo
 *                    renovamos automáticamente cuando expira.
 *
 * Endpoints usados:
 *   - POST /oauth/token  (renovar access_token)
 *   - POST /v2/bills/validate  (emitir factura electrónica)
 *
 * IMPORTANTE: este módulo es server-only. NUNCA importar desde un
 * Client Component: las credenciales saldrían al bundle.
 */

// ---------------------------------------------------------------------------
// Constantes
// ---------------------------------------------------------------------------

const FACTUS_SANDBOX_BASE_URL = "https://api-sandbox.factus.com.co"
const FACTUS_PROD_BASE_URL = "https://api.factus.com.co"

/**
 * URL base de la API de Factus.
 *
 * Resolución (en orden de prioridad):
 *   1. `FACTUS_BASE_URL` explícito (override total).
 *   2. `FACTUS_SANDBOX=false` → producción.
 *   3. Por defecto → sandbox.
 */
export const FACTUS_BASE_URL =
  process.env.FACTUS_BASE_URL ??
  (process.env.FACTUS_SANDBOX === "false"
    ? FACTUS_PROD_BASE_URL
    : FACTUS_SANDBOX_BASE_URL)

/** Margen de seguridad (segundos) al renovar el token antes del vencimiento real. */
const TOKEN_REFRESH_SKEW_SECONDS = 60

/** Timeout HTTP para llamadas a Factus. */
const FACTUS_TIMEOUT_MS = 20_000

// ---------------------------------------------------------------------------
// Tipos públicos
// ---------------------------------------------------------------------------

export { FactusError }

/** Snapshot de credenciales de un tenant (lectura cruda de la DB). */
export type FactusCredentials = {
  factus_username: string | null
  factus_password: string | null
  factus_client_id: string | null
  factus_client_secret: string | null
  factus_access_token: string | null
  factus_refresh_token: string | null
  factus_token_expires_at: string | null
}

/** Respuesta normalizada de un POST exitoso a `/v2/bills/validate`. */
export type FactusBillResponse = {
  /** CUFE (Código Único de Facturación Electrónica) devuelto por la DIAN. */
  cufe?: string | null
  /** Número de factura asignado por Factus. */
  number?: string | null
  /** URL del PDF (Representation Graph / PDF embebido). */
  pdfUrl?: string | null
  /** Estado devuelto por Factus. */
  status?: string | null
  /** Mensaje crudo de Factus (p.ej. "Documento procesado correctamente"). */
  message?: string | null
  /** Cuerpo crudo para diagnóstico. */
  raw: unknown
}

type FactusTokenResponse = {
  access_token: string
  refresh_token?: string
  expires_in: number
  token_type?: string
}

// ---------------------------------------------------------------------------
// Helpers internos
// ---------------------------------------------------------------------------

function buildUrl(path: string): string {
  const base = FACTUS_BASE_URL.replace(/\/+$/, "")
  const p = path.replace(/^\/+/, "")
  return `${base}/${p}`
}

function asRecord(v: unknown): Record<string, unknown> | null {
  if (v && typeof v === "object" && !Array.isArray(v)) {
    return v as Record<string, unknown>
  }
  return null
}

function pickString(
  obj: unknown,
  keys: readonly string[],
): string | null {
  if (!obj || typeof obj !== "object") return null
  for (const k of keys) {
    const v = (obj as Record<string, unknown>)[k]
    if (typeof v === "string" && v.length > 0) return v
  }
  return null
}

function extractErrorMessage(parsed: unknown): string | null {
  if (Array.isArray(parsed)) {
    for (const e of parsed) {
      const m = pickString(e, ["message", "error", "detail"])
      if (m) return m
    }
    return null
  }
  if (parsed && typeof parsed === "object") {
    const rec = parsed as Record<string, unknown>
    // Formato típico de Factus: { message, errors: {...}, status }
    const direct = pickString(rec, ["message", "error", "detail"])
    if (direct) return direct
    // A veces los errores vienen anidados en `errors` como objeto o array
    const errs = rec.errors
    if (Array.isArray(errs)) {
      for (const e of errs) {
        const m = pickString(e, ["message", "error"])
        if (m) return m
      }
    } else if (errs && typeof errs === "object") {
      for (const v of Object.values(errs as Record<string, unknown>)) {
        if (typeof v === "string") return v
        if (Array.isArray(v)) {
          const m = pickString(v[0], ["message"])
          if (m) return m
        }
      }
    }
  }
  return null
}

/** Indica si el tenant tiene las 4 credenciales requeridas por OAuth2. */
export function isFactusConfigured(
  creds: Partial<FactusCredentials> | Record<string, string | null>
): boolean {
  return Boolean(
    creds &&
      creds.factus_username &&
      creds.factus_password &&
      creds.factus_client_id &&
      creds.factus_client_secret
  )
}

/** Devuelve true si el token cacheado aún es válido (con skew de seguridad). */
function isTokenValid(expiresAt: string | null): boolean {
  if (!expiresAt) return false
  const t = new Date(expiresAt).getTime()
  if (Number.isNaN(t)) return false
  return t > Date.now() + TOKEN_REFRESH_SKEW_SECONDS * 1000
}

// ---------------------------------------------------------------------------
// OAuth2: gestión de tokens
// ---------------------------------------------------------------------------

/**
 * POST /oauth/token (grant_type=password) — renueva el access_token.
 * Devuelve los tokens nuevos. El caller es responsable de persistirlos
 * en la base de datos (esto evita reentradas).
 */
async function fetchNewToken(args: {
  username: string
  password: string
  clientId: string
  clientSecret: string
}): Promise<FactusTokenResponse> {
  const url = buildUrl("oauth/token")
  const body = new URLSearchParams({
    grant_type: "password",
    username: args.username,
    password: args.password,
    client_id: args.clientId,
    client_secret: args.clientSecret,
  })

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), FACTUS_TIMEOUT_MS)

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: body.toString(),
      signal: controller.signal,
    })

    const text = await res.text()
    let parsed: unknown = text
    if (text) {
      try {
        parsed = JSON.parse(text)
      } catch {
        parsed = { raw: text }
      }
    }

    if (!res.ok) {
      const message =
        extractErrorMessage(parsed) ??
        `Factus respondió HTTP ${res.status} al renovar el token`
      throw new FactusError(message, res.status, parsed)
    }

    const rec = asRecord(parsed)
    const accessToken = pickString(rec ?? {}, ["access_token"])
    const expiresIn = Number((rec ?? {}).expires_in ?? 0)
    if (!accessToken || !Number.isFinite(expiresIn) || expiresIn <= 0) {
      throw new FactusError(
        "Factus no devolvió un access_token válido al renovar.",
        res.status,
        parsed
      )
    }

    return {
      access_token: accessToken,
      refresh_token: pickString(rec ?? {}, ["refresh_token"]) ?? undefined,
      expires_in: expiresIn,
      token_type: pickString(rec ?? {}, ["token_type"]) ?? undefined,
    }
  } catch (err) {
    if (err instanceof FactusError) throw err
    if ((err as { name?: string }).name === "AbortError") {
      throw new FactusError(
        `Tiempo de espera agotado (${FACTUS_TIMEOUT_MS / 1000}s) contactando a Factus.`
      )
    }
    throw new FactusError(
      err instanceof Error
        ? err.message
        : "Error desconocido al renovar token de Factus."
    )
  } finally {
    clearTimeout(timeoutId)
  }
}

/**
 * Lee las credenciales + token cacheado de un tenant.
 * Helper interno para no repetir el `select`.
 */
async function loadTenantFactusCreds(
  tenantId: string
): Promise<FactusCredentials | null> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("tenants")
    .select(
      "factus_username, factus_password, factus_client_id, " +
        "factus_client_secret, factus_access_token, factus_refresh_token, " +
        "factus_token_expires_at"
    )
    .eq("id", tenantId)
    .maybeSingle()
  if (error) {
    throw new FactusError(`No pude leer las credenciales de Factus: ${error.message}`)
  }
  if (!data) return null
  return data as unknown as FactusCredentials
}

/**
 * Persiste los tokens nuevos en la base de datos.
 * Devuelve la fecha de expiración calculada.
 */
async function persistTokens(
  tenantId: string,
  tokens: FactusTokenResponse
): Promise<string> {
  const expiresAt = new Date(
    Date.now() + tokens.expires_in * 1000
  ).toISOString()
  const supabase = await createClient()
  const update: Partial<Tenant> = {
    factus_access_token: tokens.access_token,
    factus_token_expires_at: expiresAt,
  }
  if (tokens.refresh_token) {
    update.factus_refresh_token = tokens.refresh_token
  }
  const { error } = await supabase
    .from("tenants")
    .update(update)
    .eq("id", tenantId)
  if (error) {
    // No es fatal: el token en memoria sigue funcionando para esta
    // request, simplemente no quedará cacheado para la próxima.
    // Lo registramos en consola para diagnóstico.
    console.error("persistTokens:", error)
  }
  return expiresAt
}

/**
 * Devuelve un access_token válido para el tenant. Si el cache está
 * vencido o no existe, lo renueva contra Factus y lo guarda.
 *
 * Por defecto, REUTILIZA el cache si todavía es válido
 * (no llama a /oauth/token en cada emit). Con `{ forceRefresh: true }`
 * ignora el cache y va directo a renovar (útil para "Probar conexión").
 *
 * Lanza FactusError si:
 *  - El tenant no tiene las 4 credenciales configuradas.
 *  - Factus rechaza la autenticación (401/403/400).
 *  - Hay timeout o error de red.
 */
export async function getFactusAccessToken(
  tenantId: string,
  opts: { forceRefresh?: boolean } = {}
): Promise<string> {
  const creds = await loadTenantFactusCreds(tenantId)
  if (!creds) {
    throw new FactusError("Negocio no encontrado.", 404)
  }
  if (!isFactusConfigured(creds)) {
    throw new FactusError(
      "Faltan credenciales de Factus. Configúralas en Configuración → Facturación Electrónica (Factus).",
      400
    )
  }

  // 1. Reutilizar cache si todavía es válido.
  if (
    !opts.forceRefresh &&
    creds.factus_access_token &&
    isTokenValid(creds.factus_token_expires_at)
  ) {
    return creds.factus_access_token
  }

  // 2. Renovar.
  const tokens = await fetchNewToken({
    username: creds.factus_username!,
    password: creds.factus_password!,
    clientId: creds.factus_client_id!,
    clientSecret: creds.factus_client_secret!,
  })
  await persistTokens(tenantId, tokens)
  return tokens.access_token
}

// ---------------------------------------------------------------------------
// Emisión: POST /v2/bills/validate
// ---------------------------------------------------------------------------

/**
 * POST /v2/bills/validate — emite una factura electrónica en Factus.
 *
 * @param tenantId     Tenant que emite.
 * @param payload      Cuerpo JSON que devuelve `mapFacturaToFactusPayload`.
 *
 * OPT: si Factus responde 401 (token cacheado revocado/expirado en su lado
 * aunque nuestro reloj lo creyera válido), reintenta UNA vez con un token
 * recién renovado (`forceRefresh`).
 */
export async function postFacturaToFactus(
  tenantId: string,
  payload: unknown
): Promise<FactusBillResponse> {
  const url = buildUrl("v2/bills/validate")

  async function attempt(token: string): Promise<FactusBillResponse> {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), FACTUS_TIMEOUT_MS)
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      })

      const text = await res.text()
      let parsed: unknown = text
      if (text) {
        try {
          parsed = JSON.parse(text)
        } catch {
          parsed = { raw: text }
        }
      }

      if (!res.ok) {
        const message =
          extractErrorMessage(parsed) ??
          `Factus respondió HTTP ${res.status} al emitir la factura`
        throw new FactusError(message, res.status, parsed)
      }

      // Estructura típica de respuesta exitosa de Factus:
      //   {
      //     status: "Created",
      //     message: "...",
      //     data: {
      //       bill: { number, cufe, status, ... },
      //       public_url: "https://...",
      //       ...
      //     }
      //   }
      const root = asRecord(parsed) ?? {}
      const data = asRecord(root.data) ?? {}
      const bill = asRecord(data.bill) ?? {}

      return {
        cufe: pickString(bill, ["cufe", "uuid"]) ?? null,
        number: pickString(bill, ["number", "number_template", "prefix_number"])
          ?? pickString(data, ["number"])
          ?? null,
        pdfUrl:
          pickString(data, ["public_url", "pdf_url", "pdf", "url"]) ??
          pickString(bill, ["public_url", "pdf_url"]) ??
          null,
        status:
          pickString(bill, ["status", "state", "legal_status"]) ??
          pickString(root, ["status"]) ??
          null,
        message: pickString(root, ["message"]) ?? null,
        raw: parsed,
      }
    } catch (err) {
      if (err instanceof FactusError) throw err
      if ((err as { name?: string }).name === "AbortError") {
        throw new FactusError(
          `Tiempo de espera agotado (${FACTUS_TIMEOUT_MS / 1000}s) contactando a Factus.`
        )
      }
      throw new FactusError(
        err instanceof Error
          ? err.message
          : "Error desconocido al emitir la factura en Factus."
      )
    } finally {
      clearTimeout(timeoutId)
    }
  }

  try {
    return await attempt(await getFactusAccessToken(tenantId))
  } catch (err) {
    // Token cacheado rechazado: renovamos y reintentamos una sola vez.
    if (err instanceof FactusError && err.status === 401) {
      const fresh = await getFactusAccessToken(tenantId, { forceRefresh: true })
      return attempt(fresh)
    }
    throw err
  }
}

// ---------------------------------------------------------------------------
// Helper de mensajes legibles
// ---------------------------------------------------------------------------

/** Traduce un error de Factus a un mensaje legible para el operador. */
export function factusErrorMessage(err: unknown): string {
  if (err instanceof FactusError) {
    if (err.status === 401 || err.status === 403) {
      return `Factus rechazó las credenciales (HTTP ${err.status}). Verifica Email, Password, Client ID y Client Secret.`
    }
    if (err.status === 400) {
      return `Factus rechazó la solicitud: ${err.message}`
    }
    if (err.status === 404) {
      return `Factus no encontró el recurso solicitado. ${err.message}`
    }
    if (err.status === 422) {
      return `Factus rechazó la factura por validación: ${err.message}`
    }
    return `Factus respondió HTTP ${err.status ?? "?"}: ${err.message}`
  }
  return (err as Error)?.message ?? "Error desconocido"
}
