// Menjalankan rekap dari teks CSV: memuat master dari DB lalu memanggil computeRecap (murni).
// Dipakai halaman rekap dan penyimpanan history supaya angka keduanya selalu dari jalur yang sama.
import { loadDeviceMaster } from "@/lib/devices/queries";
import { loadSecurityNiks } from "@/lib/employees/queries";
import { computeRecap, type RecapStats } from "@/lib/recap";

export async function runRecap(p: {
  frCsv: string;
  biostarCsv: string;
  startTime: string;
  endTime: string;
}): Promise<RecapStats> {
  const [securityNiks, master] = await Promise.all([loadSecurityNiks(), loadDeviceMaster()]);
  return computeRecap({
    ...p,
    securityNiks,
    doorToLine: master.doorToLine,
    lineSites: master.lineSites,
  });
}
