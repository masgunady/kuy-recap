import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAccess, denialMessage } from "@/lib/auth/guard";
import { buildRecapWorkbook } from "@/lib/history/export";
import { getRecapDetail, writeAudit } from "@/lib/history/queries";
import { isUuid } from "@/lib/history/validation";

export const dynamic = "force-dynamic";

// Ekspor xlsx satu rekap. Otorisasi diperiksa di sini (selain proxy) dan ekspor dicatat di audit_logs.
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const access = await requireAccess("history");
  if (!access.ok) {
    return NextResponse.json(
      { error: denialMessage(access) },
      { status: access.reason === "unauthenticated" ? 401 : 403 },
    );
  }
  const { id } = await ctx.params;
  if (!isUuid(id)) return NextResponse.json({ error: "History tidak ditemukan." }, { status: 404 });
  try {
    const detail = await getRecapDetail(db, id);
    if (!detail) return NextResponse.json({ error: "History tidak ditemukan." }, { status: 404 });
    await writeAudit(db, {
      userId: access.userId,
      action: "recap.export",
      entityId: id,
      meta: {
        dataDateFrom: detail.dataDateFrom,
        dataDateTo: detail.dataDateTo,
        startTime: detail.startTime,
        endTime: detail.endTime,
      },
    });
    const body = await buildRecapWorkbook(detail);
    const name = `rekap-${detail.dataDateFrom}-${detail.startTime.replace(":", "")}-${detail.endTime.replace(":", "")}.xlsx`;
    return new NextResponse(new Uint8Array(body), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${name}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    console.error("Gagal mengekspor history rekap:", e);
    return NextResponse.json({ error: "Gagal mengekspor. Coba lagi." }, { status: 500 });
  }
}
