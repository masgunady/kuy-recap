"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, securityEmployees } from "@/lib/db";
import { requireAccess, denialMessage } from "@/lib/auth/guard";
import { parseEmployeeInput } from "@/lib/employees/validation";
import { analyzeEmployeeRows, ImportFormatError, type ImportReport } from "@/lib/employees/import";
import { parseUpload } from "@/lib/employees/file-parse";
import { applyEmployeeImport, existingNiks } from "@/lib/employees/queries";

// Semua action di file ini memanggil requireAccess("manage_employees") lebih dulu (hanya admin).
export type ActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; error: string };

const DB_ERROR = "Gagal menyimpan ke database. Coba lagi.";
const DUP_NIK = "NIK sudah terdaftar (mungkin nonaktif). Cek daftar karyawan, lalu aktifkan atau ubah.";

async function guard(): Promise<{ ok: true } | { ok: false; error: string }> {
  const access = await requireAccess("manage_employees");
  return access.ok ? { ok: true } : { ok: false, error: denialMessage(access) };
}

function isUniqueViolation(e: unknown): boolean {
  const code = (e as { code?: string; cause?: { code?: string } })?.code
    ?? (e as { cause?: { code?: string } })?.cause?.code;
  return code === "23505";
}

function fail(e: unknown): { ok: false; error: string } {
  if (isUniqueViolation(e)) return { ok: false, error: DUP_NIK };
  console.error("Aksi karyawan gagal:", e);
  return { ok: false, error: DB_ERROR };
}

export async function createEmployeeAction(raw: unknown): Promise<ActionResult> {
  const g = await guard();
  if (!g.ok) return g;
  const p = parseEmployeeInput(raw);
  if (!p.ok) return p;
  try {
    await db.insert(securityEmployees).values(p.data);
    revalidatePath("/employees");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function updateEmployeeAction(id: string, raw: unknown): Promise<ActionResult> {
  const g = await guard();
  if (!g.ok) return g;
  const p = parseEmployeeInput(raw);
  if (!p.ok) return p;
  try {
    const res = await db
      .update(securityEmployees)
      .set(p.data)
      .where(eq(securityEmployees.id, id))
      .returning({ id: securityEmployees.id });
    if (res.length === 0) return { ok: false, error: "Karyawan tidak ditemukan." };
    revalidatePath("/employees");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// Nonaktifkan, bukan hapus. Orang nonaktif tidak dihitung sebagai Pengamanan pada rekap,
// tetapi tetap terhitung sebagai pegawai hadir.
export async function setEmployeeActiveAction(id: string, isActive: boolean): Promise<ActionResult> {
  const g = await guard();
  if (!g.ok) return g;
  try {
    const res = await db
      .update(securityEmployees)
      .set({ isActive })
      .where(eq(securityEmployees.id, id))
      .returning({ id: securityEmployees.id });
    if (res.length === 0) return { ok: false, error: "Karyawan tidak ditemukan." };
    revalidatePath("/employees");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export type ImportSummary = {
  totalRows: number;
  blank: number;
  toAdd: number;
  existing: number;
  duplicates: { row: number; nik: string }[];
  unknown: { row: number; value: string; reason: string }[];
};

function summarize(r: ImportReport): ImportSummary {
  return {
    totalRows: r.totalRows,
    blank: r.blank,
    toAdd: r.toAdd.length,
    existing: r.existing.length,
    duplicates: r.duplicates,
    unknown: r.unknown,
  };
}

async function analyzeUpload(formData: FormData): Promise<ImportReport> {
  const file = formData.get("file");
  if (!(file instanceof File)) throw new ImportFormatError("Pilih file CSV atau xlsx dulu.");
  const rows = await parseUpload(file);
  return analyzeEmployeeRows(rows, await existingNiks());
}

function importError(e: unknown): { ok: false; error: string } {
  if (e instanceof ImportFormatError) return { ok: false, error: e.message };
  console.error("Impor karyawan gagal:", e);
  return { ok: false, error: "Gagal memproses file atau membaca database. Coba lagi." };
}

// Impor CSV/xlsx dinonaktifkan sementara (tombol disembunyikan di UI). Ubah ke true untuk mengaktifkan lagi.
const IMPORT_ENABLED = false;
const IMPORT_OFF = { ok: false, error: "Impor karyawan dinonaktifkan." } as const;

// Tahap 1: pratinjau. Tidak menulis apa pun ke database.
export async function previewEmployeeImportAction(formData: FormData): Promise<ActionResult<ImportSummary>> {
  const g = await guard();
  if (!g.ok) return g;
  if (!IMPORT_ENABLED) return IMPORT_OFF;
  try {
    return { ok: true, data: summarize(await analyzeUpload(formData)) };
  } catch (e) {
    return importError(e);
  }
}

// Tahap 2: file dianalisis ulang di server (tidak percaya hasil pratinjau dari klien), lalu ditulis dalam satu transaksi.
export async function applyEmployeeImportAction(
  formData: FormData,
): Promise<ActionResult<ImportSummary & { added: number; updated: number }>> {
  const g = await guard();
  if (!g.ok) return g;
  if (!IMPORT_ENABLED) return IMPORT_OFF;
  const updateExisting = formData.get("updateExisting") === "true";
  try {
    const report = await analyzeUpload(formData);
    const { added, updated } = await db.transaction((tx) =>
      applyEmployeeImport(tx, report.toAdd, report.existing, updateExisting),
    );
    revalidatePath("/employees");
    return { ok: true, data: { ...summarize(report), added, updated } };
  } catch (e) {
    return importError(e);
  }
}
