"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { AlertTriangle, Check, History } from "lucide-react";
import { saveRecapAction, type SaveResult } from "@/app/actions/history-actions";
import type { DataDates } from "@/lib/recap-meta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

// Berkas dan rentang jam yang dipakai saat rekap diproses (bukan isi input saat ini, yang bisa sudah berubah).
export type ProcessedInput = {
  fileFr: File;
  fileBiostar: File;
  startTime: string;
  endTime: string;
  startDate?: string; // kosong = tanpa filter tanggal (input tanggal sudah dihapus dari form)
  endDate?: string;
  mobileLine: string; // kosong = bawaan master
  dataDates: DataDates | null;
};

const dt = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" });

// Penyimpanan hanya lewat tombol ini, tidak pernah otomatis.
export function SaveToHistory({ processed }: { processed: ProcessedInput }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [note, setNote] = useState("");
  const [result, setResult] = useState<SaveResult | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);

  const startDate = processed.startDate ?? "";
  const endDate = processed.endDate ?? "";
  const ranged = !!startDate && !!endDate;

  function openDialog() {
    // Dengan filter tanggal, tanggal data = rentang filter (dikunci); selain itu dari isi CSV.
    setFrom(ranged ? startDate : (processed.dataDates?.from ?? ""));
    setTo(ranged ? endDate : (processed.dataDates?.to ?? ""));
    setNote("");
    setResult(null);
    setSavedId(null);
    setOpen(true);
  }

  function submit(force: boolean) {
    const fd = new FormData();
    fd.append("fileFr", processed.fileFr);
    fd.append("fileBiostar", processed.fileBiostar);
    fd.append("startTime", processed.startTime);
    fd.append("endTime", processed.endTime);
    fd.append("startDate", startDate);
    fd.append("endDate", endDate);
    fd.append("mobileLine", processed.mobileLine);
    fd.append("dataDateFrom", from);
    fd.append("dataDateTo", to);
    fd.append("note", note);
    fd.append("force", String(force));
    setResult(null);
    start(async () => {
      try {
        const r = await saveRecapAction(fd);
        if (r.ok) {
          setSavedId(r.id);
        } else setResult(r);
      } catch {
        setResult({ ok: false, error: "Gagal menghubungi server." });
      }
    });
  }

  const dup = result && !result.ok ? result.duplicate : undefined;

  return (
    <>
      <Button onClick={openDialog} variant="outline" className="rounded-[10px] border-line bg-white font-semibold text-brand-700 hover:border-brand-600 hover:bg-[#E1E0FF]">
        <History className="mr-2 h-4 w-4" />
        Simpan ke history
      </Button>

      <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Simpan ke history</DialogTitle>
            <DialogDescription>
              Yang disimpan hanya angka rekap (tanpa NIK dan nama) dan hash file CSV. CSV-nya sendiri tidak disimpan.
              Angka tidak berubah walaupun master device atau karyawan diubah kemudian.
            </DialogDescription>
          </DialogHeader>

          {savedId ? (
            <>
              <div role="status" className="flex items-center gap-2 rounded-md border border-[#3E3EF0]/30 bg-[#3E3EF0]/10 p-3 text-sm text-brand-900">
                <Check className="h-4 w-4 text-[#3E3EF0]" aria-hidden /> Rekap tersimpan.
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setOpen(false)}>Tutup</Button>
                <Button asChild className="bg-brand-600 text-white hover:bg-brand-700">
                  <Link href={`/history/${savedId}`}>Lihat di history</Link>
                </Button>
              </DialogFooter>
            </>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submit(false);
              }}
              className="space-y-4"
            >
              <p className="text-sm">
                Rentang: <span className="font-semibold">
                  {ranged ? `${startDate.split("-").reverse().join("/")} ${processed.startTime} s/d ${endDate.split("-").reverse().join("/")} ${processed.endTime}` : `${processed.startTime} s/d ${processed.endTime}`}
                </span>
                {processed.mobileLine && <> · Perangkat bergerak dihitung di <span className="font-semibold">{processed.mobileLine}</span></>}
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="sh-from" className="mb-1 block text-xs">Tanggal data (dari)</Label>
                  <Input id="sh-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} readOnly={ranged} required />
                </div>
                <div>
                  <Label htmlFor="sh-to" className="mb-1 block text-xs">Sampai</Label>
                  <Input id="sh-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} readOnly={ranged} required />
                </div>
              </div>
              {ranged && <p className="text-xs text-muted-foreground">Tanggal data mengikuti rentang filter.</p>}
              {!ranged && !processed.dataDates && (
                <p className="text-xs text-amber-700">Tanggal tidak terbaca dari CSV. Isi manual.</p>
              )}
              <div>
                <Label htmlFor="sh-note" className="mb-1 block text-xs">Catatan (opsional)</Label>
                <Input id="sh-note" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
                <p className="mt-1 text-xs text-muted-foreground">Jangan menulis nama atau NIK orang.</p>
              </div>

              {result && !result.ok && (
                <div role="alert" className={`rounded-md border p-3 text-sm ${dup ? "border-amber-300 bg-amber-50 text-amber-900" : "border-red-200 bg-red-50 text-red-700"}`}>
                  {dup && <AlertTriangle className="mr-1 inline h-4 w-4" aria-hidden />}
                  {result.error}
                  {dup && (
                    <div className="mt-1 text-xs">
                      Disimpan {dt.format(new Date(dup.createdAt))} oleh {dup.creatorName ?? "-"}, jam {dup.startTime}–{dup.endTime}.{" "}
                      <Link className="underline" href={`/history/${dup.id}`}>Lihat</Link>
                    </div>
                  )}
                </div>
              )}

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>Batal</Button>
                {dup ? (
                  <Button type="button" onClick={() => submit(true)} disabled={pending} className="bg-amber-600 text-white hover:bg-amber-700">
                    {pending ? "Menyimpan…" : "Tetap simpan"}
                  </Button>
                ) : (
                  <Button type="submit" disabled={pending || !from || !to} className="bg-brand-600 text-white hover:bg-brand-700">
                    {pending ? "Menyimpan…" : "Simpan"}
                  </Button>
                )}
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
