"use server";

import { requireAccess, denialMessage } from "@/lib/auth/guard";
import { can } from "@/lib/auth/authorize";
import { runRecapFull } from "@/lib/recap-run";
import { parseRecapOptions } from "@/lib/recap-options";
import { countSkippedRows, extractDataDates, type DataDates, type SkippedRows } from "@/lib/recap-meta";
import { CsvFormatError, type RecapStats } from "@/lib/recap";

export type { MultiLinePerson } from "@/lib/recap";

export type RecapResult =
  | { success: true; stats: RecapStats; lineNames: string[]; canManageDevices: boolean; dataDates: DataDates | null; skippedRows: SkippedRows }
  | { success: false; error: string };

export async function processCombinedCsv(
  formData: FormData,
): Promise<RecapResult> {
  const access = await requireAccess("recap");
  if (!access.ok) return { success: false, error: denialMessage(access) };

  const fileFr = formData.get("fileFr") as File | null;
  const fileBiostar = formData.get("fileBiostar") as File | null;
  if (!fileFr || !fileBiostar)
    return { success: false, error: "Harap upload kedua file" };

  const opts = parseRecapOptions({
    startTime: formData.get("startTime"),
    endTime: formData.get("endTime"),
    startDate: formData.get("startDate"),
    endDate: formData.get("endDate"),
    mobileLine: formData.get("mobileLine"),
  });
  if (!opts.ok) return { success: false, error: opts.error };

  try {
    // NIK pengamanan (hanya karyawan aktif), device, dan Line semuanya dari database.
    const frCsv = await fileFr.text();
    const biostarCsv = await fileBiostar.text();
    const { stats, lineNames } = await runRecapFull({ frCsv, biostarCsv, ...opts.data });
    return {
      success: true,
      stats,
      lineNames,
      canManageDevices: can(access.role, "manage_devices"),
      dataDates: extractDataDates(frCsv, biostarCsv),
      skippedRows: countSkippedRows(frCsv, biostarCsv),
    };
  } catch (error) {
    if (error instanceof CsvFormatError) {
      return { success: false, error: error.message };
    }
    console.error("Gagal memproses rekap:", error);
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Terjadi kesalahan saat memproses data.",
    };
  }
}
