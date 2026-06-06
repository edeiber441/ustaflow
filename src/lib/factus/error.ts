/**
 * Error tipado de Factus.
 *
 * Exportado en su propio módulo para evitar ciclos entre `client.ts`
 * y `mapper.ts` (peer modules, no jerárquicos).
 */
export class FactusError extends Error {
  readonly status?: number
  readonly body: unknown
  constructor(message: string, status?: number, body: unknown = null) {
    super(message)
    this.name = "FactusError"
    this.status = status
    this.body = body
  }
}
