"use server";

import { getSecurityNiks, getDoorMapping } from "@/lib/google-sheets";
import { requireAccess, denialMessage } from "@/lib/auth/guard";
import { computeRecap, CsvFormatError, type RecapStats } from "@/lib/recap";

export type { MultiLinePerson } from "@/lib/recap";

export type RecapResult =
  | { success: true; stats: RecapStats }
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
    const [securityNiks, doorToLine] = await Promise.all([
      getSecurityNiks("BIOSTAR"),
      getDoorMapping(),
    ]);

    const stats = computeRecap({
      frCsv: await fileFr.text(),
      biostarCsv: await fileBiostar.text(),
      startTime,
      endTime,
      securityNiks: new Set(securityNiks),
      doorToLine,
    });
    return { success: true, stats };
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
