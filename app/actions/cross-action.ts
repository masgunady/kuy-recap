"use server";

import { requireAccess, denialMessage } from "@/lib/auth/guard";
import { can } from "@/lib/auth/authorize";
import { runRecap } from "@/lib/recap-run";
import { extractDataDates, type DataDates } from "@/lib/recap-meta";
import { CsvFormatError, type RecapStats } from "@/lib/recap";

export type { MultiLinePerson } from "@/lib/recap";

export type RecapResult =
  | { success: true; stats: RecapStats; canManageDevices: boolean; dataDates: DataDates | null }
  | { success: false; error: string };

export async function processCombinedCsv(
  formData: FormData,
): Promise<RecapResult> {
  const access = await requireAccess("recap");
  if (!access.ok) return { success: false, error: denialMessage(access) };

  const fileFr = formData.get("fileFr") as File | null;
  const fileBiostar = formData.get("fileBiostar") as File | null;
  const startTime = (formData.get("startTime") as string) || "00:00";
  const endTime = (formData.get("endTime") as string) || "23:59";

  if (!fileFr || !fileBiostar)
    return { success: false, error: "Harap upload kedua file" };

  try {
    // NIK pengamanan (hanya karyawan aktif), device, dan Line semuanya dari database.
    const frCsv = await fileFr.text();
    const biostarCsv = await fileBiostar.text();
    const stats = await runRecap({ frCsv, biostarCsv, startTime, endTime });
    return {
      success: true,
      stats,
      canManageDevices: can(access.role, "manage_devices"),
      dataDates: extractDataDates(frCsv, biostarCsv),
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
