"use server";

import { getSecurityNiks } from "@/lib/google-sheets";
import { requireAccess, denialMessage } from "@/lib/auth/guard";
import { can } from "@/lib/auth/authorize";
import { loadDeviceMaster } from "@/lib/devices/queries";
import { computeRecap, CsvFormatError, type RecapStats } from "@/lib/recap";

export type { MultiLinePerson } from "@/lib/recap";

export type RecapResult =
  | { success: true; stats: RecapStats; canManageDevices: boolean }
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
    // NIK pengamanan masih dari Sheets (sampai Fase 4). Device dan Line dari database.
    const [securityNiks, master] = await Promise.all([
      getSecurityNiks("BIOSTAR"),
      loadDeviceMaster(),
    ]);

    const stats = computeRecap({
      frCsv: await fileFr.text(),
      biostarCsv: await fileBiostar.text(),
      startTime,
      endTime,
      securityNiks: new Set(securityNiks),
      doorToLine: master.doorToLine,
      lineSites: master.lineSites,
    });
    return { success: true, stats, canManageDevices: can(access.role, "manage_devices") };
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
