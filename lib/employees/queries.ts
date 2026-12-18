import { asc, eq, sql } from "drizzle-orm";
import { db, securityEmployees } from "@/lib/db";
import type { EmployeeInput } from "./validation";

// Executor: db biasa atau transaksi (test memakai transaksi yang di-rollback).
export type Exec = Pick<typeof db, "select" | "insert" | "update">;

// NIK pengamanan untuk rekap: hanya karyawan aktif. Melempar error bila DB gagal (jangan menghasilkan angka 0).
export async function loadSecurityNiks(exec: Exec = db): Promise<Set<string>> {
  try {
    const rows = await exec
      .select({ nik: securityEmployees.nik })
      .from(securityEmployees)
      .where(eq(securityEmployees.isActive, true));
    return new Set(rows.map((r) => r.nik));
  } catch (error) {
    console.error("Gagal membaca daftar karyawan pengamanan:", error);
    throw new Error("Gagal membaca daftar karyawan pengamanan dari database. Rekap dibatalkan.");
  }
}

export async function listEmployees(exec: Exec = db) {
  return exec
    .select({
      id: securityEmployees.id,
      nik: securityEmployees.nik,
      npAsli: securityEmployees.npAsli,
      nama: securityEmployees.nama,
      jabatan: securityEmployees.jabatan,
      kodeUnit: securityEmployees.kodeUnit,
      unitKerja: securityEmployees.unitKerja,
      departemen: securityEmployees.departemen,
      isActive: securityEmployees.isActive,
    })
    .from(securityEmployees)
    .orderBy(asc(securityEmployees.nama), asc(securityEmployees.nik));
}

// Agregat: kolom diberi awalan tabel secara eksplisit (jebakan subquery Drizzle).
export async function countEmployees(exec: Exec = db): Promise<{ total: number; active: number }> {
  const [r] = await exec
    .select({
      total: sql<number>`count(*)::int`,
      active: sql<number>`(count(*) filter (where "security_employees"."is_active"))::int`,
    })
    .from(securityEmployees);
  return { total: r?.total ?? 0, active: r?.active ?? 0 };
}

export async function existingNiks(exec: Exec = db): Promise<Set<string>> {
  const rows = await exec.select({ nik: securityEmployees.nik }).from(securityEmployees);
  return new Set(rows.map((r) => r.nik));
}

const CHUNK = 500;

// Menulis hasil analisis. Baris baru ditambahkan (konflik NIK dilewati, aman dari balapan).
// Bila updateExisting: kolom yang terisi di file menimpa data lama, sel kosong tidak menghapus. Status aktif tidak disentuh.
export async function applyEmployeeImport(
  exec: Exec,
  toAdd: EmployeeInput[],
  existing: EmployeeInput[],
  updateExisting: boolean,
): Promise<{ added: number; updated: number }> {
  let added = 0;
  for (let i = 0; i < toAdd.length; i += CHUNK) {
    const res = await exec
      .insert(securityEmployees)
      .values(toAdd.slice(i, i + CHUNK))
      .onConflictDoNothing({ target: securityEmployees.nik })
      .returning({ id: securityEmployees.id });
    added += res.length;
  }
  let updated = 0;
  if (updateExisting) {
    const t = securityEmployees;
    for (let i = 0; i < existing.length; i += CHUNK) {
      const res = await exec
        .insert(t)
        .values(existing.slice(i, i + CHUNK))
        .onConflictDoUpdate({
          target: t.nik,
          set: {
            npAsli: sql`excluded."np_asli"`,
            nama: sql`coalesce(excluded."nama", "security_employees"."nama")`,
            jabatan: sql`coalesce(excluded."jabatan", "security_employees"."jabatan")`,
            kodeUnit: sql`coalesce(excluded."kode_unit", "security_employees"."kode_unit")`,
            unitKerja: sql`coalesce(excluded."unit_kerja", "security_employees"."unit_kerja")`,
            departemen: sql`coalesce(excluded."departemen", "security_employees"."departemen")`,
            updatedAt: sql`now()`,
          },
        })
        .returning({ id: t.id });
      updated += res.length;
    }
  }
  return { added, updated };
}
