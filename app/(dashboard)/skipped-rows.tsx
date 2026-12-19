import { AlertTriangle } from "lucide-react";
import type { SkippedRows } from "@/lib/recap-meta";

// Peringatan baris CSV yang strukturnya rusak dan dilewati rekap. Angka rekap tidak dikoreksi di sini.
export function SkippedRowsWarning({ skipped }: { skipped: SkippedRows }) {
  const total = skipped.fr + skipped.biostar;
  if (total === 0) return null;
  const parts = [
    skipped.fr > 0 ? `${skipped.fr.toLocaleString()} baris FR` : "",
    skipped.biostar > 0 ? `${skipped.biostar.toLocaleString()} baris Biostar` : "",
  ].filter(Boolean);
  return (
    <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 sm:col-span-2">
      <p className="flex items-center gap-2 font-semibold">
        <AlertTriangle className="h-4 w-4" />
        {parts.join(" dan ")} tidak terbaca dan dilewati
      </p>
      <p className="mt-1 text-xs">
        Strukturnya rusak (kolom tidak lengkap), biasanya karena berkas disimpan ulang oleh Excel atau editor CSV
        lain. Bila baris itu berada di rentang jam yang dipilih, orangnya tidak ikut terhitung. Ambil ulang berkas
        dari sumbernya, atau edit dengan editor teks biasa, lalu proses lagi.
      </p>
    </div>
  );
}
