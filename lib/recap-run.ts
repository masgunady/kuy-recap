// Menjalankan rekap dari teks CSV: memuat master dari DB lalu memanggil computeRecap (murni).
// Dipakai halaman rekap dan penyimpanan history supaya angka keduanya selalu dari jalur yang sama.
import { loadDeviceMaster } from "@/lib/devices/queries";
import { loadSecurityNiks } from "@/lib/employees/queries";
import { computeRecap, CsvFormatError, type RecapStats } from "@/lib/recap";

export type RunRecapInput = {
  frCsv: string;
  biostarCsv: string;
  startTime: string;
  endTime: string;
  startDate?: string;
  endDate?: string;
  mobileLine?: string;
};

// Mengembalikan juga daftar Line yang bisa dipilih untuk perangkat bergerak (Line yang punya device aktif).
export async function runRecapFull(p: RunRecapInput): Promise<{ stats: RecapStats; lineNames: string[] }> {
  const [securityNiks, master] = await Promise.all([loadSecurityNiks(), loadDeviceMaster()]);
  const lineNames = Object.keys(master.lineSites).sort((a, b) => a.localeCompare(b));
  if (p.mobileLine && !lineNames.includes(p.mobileLine))
    throw new CsvFormatError("Line untuk perangkat bergerak tidak ditemukan. Pilih Line dari daftar.");
  const stats = computeRecap({
    ...p,
    securityNiks,
    doorToLine: master.doorToLine,
    lineSites: master.lineSites,
    mobileKeys: master.mobileKeys,
  });
  return { stats, lineNames };
}

export async function runRecap(p: RunRecapInput): Promise<RecapStats> {
  return (await runRecapFull(p)).stats;
}
