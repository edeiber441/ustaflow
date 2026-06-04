import { randomBytes } from "crypto"

/**
 * Genera una contraseña aleatoria sin caracteres ambiguos.
 * 14 chars alfanuméricos (sin 0/O, 1/l/I). Lo usa tanto el admin (crear Owners)
 * como el owner (crear Workers con login).
 */
export function generatePassword(length = 14): string {
  const alphabet =
    "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789"
  const bytes = randomBytes(length)
  let out = ""
  for (let i = 0; i < length; i++) {
    out += alphabet[bytes[i] % alphabet.length]
  }
  return out
}
