"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Download, Eye, Trash2 } from "lucide-react";
import { deleteRecapAction } from "@/app/actions/history-actions";
import type { RecapListRow } from "@/lib/history/queries";
import { formatDataDate, nextSort, sortHistory, type Sort, type SortKey } from "@/lib/history/sort";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { SortButton, ariaSortOf } from "@/components/ui/sort-button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const PAGE_SIZE = 40;
const dt = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" });

export function HistoryManager({
  rows,
  creators,
  canDelete,
}: {
  rows: RecapListRow[];
  creators: { id: string; name: string }[];
  canDelete: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<RecapListRow | null>(null);
  const [filter, setFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [creator, setCreator] = useState("");
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [sort, setSort] = useState<Sort>(null);
  const sentinelRef = useRef<HTMLTableRowElement>(null);

  const q = filter.trim().toLowerCase();
  const filtered = rows.filter((r) => {
    if (creator && r.createdBy !== creator) return false;
    if (dateFrom && r.dataDateTo < dateFrom) return false;
    if (dateTo && r.dataDateFrom > dateTo) return false;
    if (!q) return true;
    return `${r.note ?? ""} ${r.creatorName ?? ""} ${formatDataDate(r.dataDateFrom, r.dataDateTo)} ${r.startTime} ${r.endTime}`
      .toLowerCase()
      .includes(q);
  });
  const shown = sortHistory(filtered, sort);
  const rendered = shown.slice(0, visible);
  const hasMore = rendered.length < shown.length;
  const ariaSort = (k: SortKey) => ariaSortOf(sort, k);
  const resetPage = () => setVisible(PAGE_SIZE);
  function toggleSort(k: SortKey) {
    setSort((cur) => nextSort(cur, k));
    resetPage();
  }

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore) return;
    const root = el.closest<HTMLElement>('[data-slot="table-container"]');
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((x) => x.isIntersecting)) setVisible((v) => v + PAGE_SIZE);
      },
      { root, rootMargin: "80px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, visible]);

  function doDelete() {
    if (!confirm) return;
    setError(null);
    start(async () => {
      try {
        const r = await deleteRecapAction(confirm.id);
        if (r.ok) {
          setConfirm(null);
          router.refresh();
        } else setError(r.error);
      } catch {
        setError("Gagal menghubungi server.");
      }
    });
  }

  return (
    <Card className="border-brand-100 shadow-sm">
      <CardHeader className="border-b bg-slate-50/50 py-3">
        <CardTitle className="text-base">History Rekap Tersimpan ({rows.length})</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 pt-4">
        {!confirm && error && (
          <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-2 text-sm text-red-700">{error}</div>
        )}
        <div className="grid gap-3 md:grid-cols-[1fr_10rem_10rem_14rem]">
          <Input
            placeholder="Cari catatan, pembuat, atau tanggal…"
            aria-label="Cari history"
            value={filter}
            onChange={(e) => { setFilter(e.target.value); resetPage(); }}
          />
          <div>
            <Label htmlFor="h-from" className="sr-only">Tanggal data dari</Label>
            <Input id="h-from" type="date" title="Tanggal data dari" value={dateFrom} onChange={(e) => { setDateFrom(e.target.value); resetPage(); }} />
          </div>
          <div>
            <Label htmlFor="h-to" className="sr-only">Tanggal data sampai</Label>
            <Input id="h-to" type="date" title="Tanggal data sampai" value={dateTo} onChange={(e) => { setDateTo(e.target.value); resetPage(); }} />
          </div>
          <NativeSelect aria-label="Pembuat" value={creator} onChange={(e) => { setCreator(e.target.value); resetPage(); }}>
            <option value="">Semua pembuat</option>
            {creators.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </NativeSelect>
        </div>
        <Table className="table-fixed min-w-[760px] md:min-w-0" containerClassName="h-[calc(100vh-26rem)] overflow-y-auto">
          <colgroup>
            <col className="w-12" />
            <col className="w-36" />
            <col className="w-28" />
            <col className="w-20" />
            <col className="w-24" />
            <col className="w-[22%]" />
            <col />
            <col className="w-32" />
          </colgroup>
          <TableHeader className="[&_th]:sticky [&_th]:top-0 [&_th]:z-10 [&_th]:bg-slate-50 [&_th]:shadow-[inset_0_-1px_0_var(--color-border)]">
            <TableRow>
              <TableHead>No</TableHead>
              <TableHead aria-sort={ariaSort("dataDate")}><SortButton label="Tanggal data" sortKey="dataDate" sort={sort} onSort={toggleSort} /></TableHead>
              <TableHead aria-sort={ariaSort("range")}><SortButton label="Jam" sortKey="range" sort={sort} onSort={toggleSort} /></TableHead>
              <TableHead aria-sort={ariaSort("total")}><SortButton label="Total" sortKey="total" sort={sort} onSort={toggleSort} /></TableHead>
              <TableHead aria-sort={ariaSort("security")}><SortButton label="Pengamanan" sortKey="security" sort={sort} onSort={toggleSort} /></TableHead>
              <TableHead aria-sort={ariaSort("creator") ?? ariaSort("createdAt")}>
                <SortButton label="Pembuat" sortKey="creator" sort={sort} onSort={toggleSort} />
                {" / "}
                <SortButton label="Waktu" sortKey="createdAt" sort={sort} onSort={toggleSort} />
              </TableHead>
              <TableHead>Catatan</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rendered.map((r, i) => (
              <TableRow key={r.id}>
                <TableCell className="text-xs text-muted-foreground tabular-nums">{i + 1}</TableCell>
                <TableCell className="text-xs">{formatDataDate(r.dataDateFrom, r.dataDateTo)}</TableCell>
                <TableCell className="text-xs tabular-nums">{r.startTime}–{r.endTime}</TableCell>
                <TableCell className="text-xs font-semibold tabular-nums">{r.totalHadir.toLocaleString("id-ID")}</TableCell>
                <TableCell className="text-xs tabular-nums">{r.totalSecurity.toLocaleString("id-ID")}</TableCell>
                <TableCell className="whitespace-normal text-xs">
                  <div className="truncate" title={r.creatorName ?? undefined}>{r.creatorName ?? "-"}</div>
                  <div className="truncate text-[11px] text-muted-foreground">{dt.format(new Date(r.createdAt))}</div>
                </TableCell>
                <TableCell className="whitespace-normal text-xs">
                  <div className="line-clamp-2 break-words" title={r.note ?? undefined}>{r.note ?? "-"}</div>
                  {r.unclassifiedDoors > 0 && (
                    <div className="mt-0.5 flex items-center gap-1 text-[11px] text-amber-700">
                      <AlertTriangle className="h-3 w-3" aria-hidden />
                      {r.unclassifiedDoors} door tak dikenal
                    </div>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-1">
                    <IconButton label={`Lihat detail rekap ${formatDataDate(r.dataDateFrom, r.dataDateTo)}`} asChild>
                      <Link href={`/history/${r.id}`}><Eye className="h-4 w-4" /></Link>
                    </IconButton>
                    <IconButton label={`Ekspor xlsx rekap ${formatDataDate(r.dataDateFrom, r.dataDateTo)}`} asChild>
                      <a href={`/history/${r.id}/export`}><Download className="h-4 w-4" /></a>
                    </IconButton>
                    {canDelete && (
                      <IconButton
                        label={`Hapus rekap ${formatDataDate(r.dataDateFrom, r.dataDateTo)}`}
                        disabled={pending}
                        onClick={() => { setError(null); setConfirm(r); }}
                      >
                        <Trash2 className="h-4 w-4 text-red-600" />
                      </IconButton>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {hasMore && (
              <TableRow ref={sentinelRef}>
                <TableCell colSpan={8} className="py-3 text-center text-xs text-muted-foreground">Memuat lebih banyak…</TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        <p className="text-xs text-muted-foreground">
          {shown.length === 0
            ? rows.length === 0 ? "Belum ada rekap yang disimpan." : "Tidak ada rekap yang cocok."
            : `Menampilkan ${rendered.length.toLocaleString("id-ID")} dari ${shown.length.toLocaleString("id-ID")} rekap`}
        </p>
      </CardContent>

      <Dialog open={!!confirm} onOpenChange={(o) => !o && !pending && setConfirm(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Hapus rekap ini?</DialogTitle>
            <DialogDescription>
              Rekap {confirm && formatDataDate(confirm.dataDateFrom, confirm.dataDateTo)} (jam {confirm?.startTime}–
              {confirm?.endTime}) dihapus permanen dan tidak bisa dikembalikan. Rekap bisa dibuat ulang dari CSV-nya.
              Penghapusan dicatat di audit log.
            </DialogDescription>
          </DialogHeader>
          {confirm && error && (
            <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-2 text-sm text-red-700">{error}</div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(null)} disabled={pending}>Batal</Button>
            <Button onClick={doDelete} disabled={pending} className="bg-red-600 text-white hover:bg-red-700">
              {pending ? "Menghapus…" : "Hapus permanen"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
