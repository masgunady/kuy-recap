import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Download } from "lucide-react";
import { db } from "@/lib/db";
import { requireAccess } from "@/lib/auth/guard";
import { getRecapDetail } from "@/lib/history/queries";
import { isUuid } from "@/lib/history/validation";
import { formatDataDate } from "@/lib/history/sort";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const dynamic = "force-dynamic";

const fmt = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" });

function Split({ label, total, j, k, b, tone }: { label: string; total: number; j: number; k: number; b: number; tone: string }) {
  return (
    <Card className={`${tone} text-white shadow-sm`}>
      <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold uppercase">{label}</CardTitle></CardHeader>
      <CardContent>
        <div className="mb-3 text-4xl font-bold">{total.toLocaleString("id-ID")}</div>
        <div className={`grid gap-4 rounded-lg bg-black/15 p-3 text-sm ${b > 0 ? "grid-cols-3" : "grid-cols-2"}`}>
          <div><div className="opacity-75">Jakarta</div><div className="text-xl font-bold">{j.toLocaleString("id-ID")}</div></div>
          <div><div className="opacity-75">Karawang</div><div className="text-xl font-bold">{k.toLocaleString("id-ID")}</div></div>
          {b > 0 && <div><div className="opacity-75">Belum ditentukan</div><div className="text-xl font-bold">{b.toLocaleString("id-ID")}</div></div>}
        </div>
      </CardContent>
    </Card>
  );
}

export default async function HistoryDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const access = await requireAccess("history");
  if (!access.ok) redirect("/");
  const { id } = await params;
  if (!isUuid(id)) notFound();

  let d: Awaited<ReturnType<typeof getRecapDetail>>;
  try {
    d = await getRecapDetail(db, id);
  } catch (e) {
    console.error("Gagal membaca detail history:", e);
    return (
      <main className="mx-auto w-full max-w-[1120px] flex-1 px-6 py-8">
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          Gagal membaca data dari database. Muat ulang halaman, atau coba beberapa saat lagi.
        </div>
      </main>
    );
  }
  if (!d) notFound();

  return (
    <main className="mx-auto w-full max-w-[1120px] flex-1 space-y-6 px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-2xl font-bold tracking-tight md:text-3xl">
            Rekap {formatDataDate(d.dataDateFrom, d.dataDateTo)}
          </h2>
          <p className="text-sm text-muted-foreground">
            Jam {d.startTime} s/d {d.endTime} · disimpan {fmt.format(new Date(d.createdAt))} oleh {d.creatorName ?? "-"}
          </p>
          {d.note && <p className="mt-1 text-sm">{d.note}</p>}
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline"><Link href="/history"><ArrowLeft className="mr-1 h-4 w-4" />Kembali</Link></Button>
          <Button asChild className="bg-brand-600 text-white hover:bg-brand-700">
            <a href={`/history/${d.id}/export`}><Download className="mr-1 h-4 w-4" />Ekspor xlsx</a>
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Split label="Total Pegawai In/Masuk" total={d.totalHadir} j={d.hadirJakarta} k={d.hadirKarawang} b={d.hadirBelumDitentukan} tone="bg-brand-500" />
        <Split label="Divisi Pengamanan" total={d.totalSecurity} j={d.securityJakarta} k={d.securityKarawang} b={d.securityBelumDitentukan} tone="bg-ungu-600" />
      </div>
      {d.multiLineCount > 0 && (
        <p className="text-sm text-muted-foreground">
          {d.multiLineCount} orang tercatat masuk di lebih dari satu Line dan dihitung sekali di Line terakhirnya.
        </p>
      )}

      <Card className="border-brand-100 shadow-sm">
        <CardHeader className="border-b bg-slate-50/50 py-3"><CardTitle className="text-sm">Jumlah Hadir Per-Line</CardTitle></CardHeader>
        <CardContent className="p-0">
          <Table className="table-fixed">
            <colgroup><col className="w-14" /><col /><col className="w-40" /></colgroup>
            <TableHeader className="bg-slate-50">
              <TableRow><TableHead className="pl-6">No</TableHead><TableHead>Area / Line</TableHead><TableHead className="pr-6 text-right">Jumlah Pegawai</TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {d.lineStats.map((l, i) => (
                <TableRow key={l.lineName}>
                  <TableCell className="pl-6 text-xs text-muted-foreground">{i + 1}</TableCell>
                  <TableCell className="truncate text-sm" title={l.lineName}>{l.lineName}</TableCell>
                  <TableCell className="pr-6 text-right font-bold tabular-nums text-brand-600">{l.total.toLocaleString("id-ID")}</TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter className="bg-slate-50">
              <TableRow><TableCell /><TableCell className="font-semibold">Total</TableCell><TableCell className="pr-6 text-right font-bold tabular-nums">{d.totalHadir.toLocaleString("id-ID")}</TableCell></TableRow>
            </TableFooter>
          </Table>
        </CardContent>
      </Card>

      {d.unclassified.length > 0 && (
        <Card className="border-amber-200 shadow-sm">
          <CardHeader className="border-b bg-amber-50 py-3"><CardTitle className="text-sm">Door tak dikenal saat rekap disimpan</CardTitle></CardHeader>
          <CardContent className="p-0">
            <Table className="table-fixed">
              <colgroup><col className="w-24" /><col /><col className="w-20" /><col className="w-20" /></colgroup>
              <TableHeader><TableRow><TableHead className="pl-6">Sumber</TableHead><TableHead>Nama door</TableHead><TableHead className="text-right">Tap</TableHead><TableHead className="pr-6 text-right">Orang</TableHead></TableRow></TableHeader>
              <TableBody>
                {d.unclassified.map((u) => (
                  <TableRow key={`${u.source}:${u.doorName}`}>
                    <TableCell className="pl-6 text-xs">{u.source}</TableCell>
                    <TableCell className="truncate text-xs" title={u.doorName}>{u.doorName}</TableCell>
                    <TableCell className="text-right tabular-nums">{u.taps}</TableCell>
                    <TableCell className="pr-6 text-right tabular-nums">{u.people}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </main>
  );
}
