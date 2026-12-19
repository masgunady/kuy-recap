"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireAccess, denialMessage } from "@/lib/auth/guard";
import { CsvFormatError } from "@/lib/recap";
import { runRecap } from "@/lib/recap-run";
import { hashCsvPair } from "@/lib/history/hash";
import { isUuid, parseSaveInput } from "@/lib/history/validation";
import { parseRecapOptions } from "@/lib/recap-options";
import {
  deleteRecapRow,
  findDuplicate,
  insertRecap,
  writeAudit,
  type DuplicateInfo,
} from "@/lib/history/queries";

// Setiap action memanggil requireAccess lebih dulu: simpan memakai "history", hapus memakai "delete_history" (admin).
export type SaveResult =
  | { ok: true; id: string }
  | { ok: false; error: string; duplicate?: DuplicateInfo };
export type DeleteResult = { ok: true } | { ok: false; error: string };

const DB_ERROR = "Gagal menyimpan ke database. Coba lagi.";
// Batas body request Vercel sekitar 4,5 MB untuk kedua file sekaligus.
const MAX_TOTAL_BYTES = 4 * 1024 * 1024;

// Menyimpan snapshot. CSV diunggah ulang dan dihitung ulang di server (bukan angka kiriman klien),
// jadi yang tersimpan identik dengan hasil computeRecap. CSV mentah tidak disimpan, hanya hash-nya.
export async function saveRecapAction(formData: FormData): Promise<SaveResult> {
  const access = await requireAccess("history");
  if (!access.ok) return { ok: false, error: denialMessage(access) };

  const fileFr = formData.get("fileFr");
  const fileBiostar = formData.get("fileBiostar");
  if (!(fileFr instanceof File) || !(fileBiostar instanceof File))
    return { ok: false, error: "Harap sertakan kedua file CSV." };
  if (fileFr.size + fileBiostar.size > MAX_TOTAL_BYTES)
    return { ok: false, error: "Ukuran kedua file melebihi 4 MB, terlalu besar untuk disimpan." };

  const parsed = parseSaveInput({
    startTime: formData.get("startTime"),
    endTime: formData.get("endTime"),
    dataDateFrom: formData.get("dataDateFrom"),
    dataDateTo: formData.get("dataDateTo"),
    note: formData.get("note"),
    force: formData.get("force") === "true",
  });
  if (!parsed.ok) return parsed;
  const opts = parseRecapOptions({
    startTime: formData.get("startTime"),
    endTime: formData.get("endTime"),
    startDate: formData.get("startDate"),
    endDate: formData.get("endDate"),
    mobileLine: formData.get("mobileLine"),
  });
  if (!opts.ok) return opts;
  const ro = opts.data;
  // Dengan filter tanggal, tanggal data = rentang filter (tidak bisa berbeda dari yang dihitung).
  const input = ro.startDate && ro.endDate ? { ...parsed.data, dataDateFrom: ro.startDate, dataDateTo: ro.endDate } : parsed.data;
  const dates = ro.startDate && ro.endDate ? { from: ro.startDate, to: ro.endDate } : undefined;

  try {
    const frCsv = await fileFr.text();
    const biostarCsv = await fileBiostar.text();
    const fileHash = hashCsvPair(frCsv, biostarCsv);

    if (!input.force) {
      const dup = await findDuplicate(db, fileHash, input.startTime, input.endTime, dates);
      if (dup) {
        return {
          ok: false,
          duplicate: dup,
          error: dup.sameRange
            ? "CSV yang sama dengan rentang yang sama sudah pernah disimpan."
            : "CSV yang sama sudah pernah disimpan dengan rentang berbeda.",
        };
      }
    }

    const stats = await runRecap({ frCsv, biostarCsv, ...ro });
    const id = await db.transaction(async (tx) => {
      const recapId = await insertRecap(tx as never, { userId: access.userId, input, fileHash, stats });
      await writeAudit(tx as never, {
        userId: access.userId,
        action: input.force ? "recap.save_duplicate" : "recap.save",
        entityId: recapId,
        meta: {
          dataDateFrom: input.dataDateFrom,
          dataDateTo: input.dataDateTo,
          startTime: input.startTime,
          endTime: input.endTime,
          ...(ro.mobileLine ? { mobileLine: ro.mobileLine } : {}),
        },
      });
      return recapId;
    });
    revalidatePath("/history");
    return { ok: true, id };
  } catch (e) {
    if (e instanceof CsvFormatError) return { ok: false, error: e.message };
    console.error("Gagal menyimpan history rekap:", e);
    return { ok: false, error: DB_ERROR };
  }
}

// Hapus permanen, hanya admin. Jejaknya tetap ada di audit_logs.
export async function deleteRecapAction(id: string): Promise<DeleteResult> {
  const access = await requireAccess("delete_history");
  if (!access.ok) return { ok: false, error: denialMessage(access) };
  if (!isUuid(id)) return { ok: false, error: "History tidak ditemukan." };
  try {
    const found = await db.transaction(async (tx) => {
      const row = await deleteRecapRow(tx as never, id);
      if (!row) return false;
      await writeAudit(tx as never, {
        userId: access.userId,
        action: "recap.delete",
        entityId: id,
        meta: {
          dataDateFrom: row.dataDateFrom,
          dataDateTo: row.dataDateTo,
          startTime: row.startTime,
          endTime: row.endTime,
        },
      });
      return true;
    });
    if (!found) return { ok: false, error: "History tidak ditemukan." };
    revalidatePath("/history");
    return { ok: true };
  } catch (e) {
    console.error("Gagal menghapus history rekap:", e);
    return { ok: false, error: "Gagal menghapus dari database. Coba lagi." };
  }
}
