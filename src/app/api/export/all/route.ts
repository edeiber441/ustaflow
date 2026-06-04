import { NextResponse } from "next/server"
import { buildTenantExport } from "@/lib/export"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

export async function GET() {
  const result = await buildTenantExport()
  if (!result.ok || !result.buffer) {
    return NextResponse.json(
      { ok: false, message: result.message ?? "No se pudo generar el export." },
      { status: 400 },
    )
  }
  return new NextResponse(new Uint8Array(result.buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${result.filename ?? "ustaflow-export.xlsx"}"`,
      "Cache-Control": "no-store",
    },
  })
}
