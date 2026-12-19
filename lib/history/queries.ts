import { asc, desc, eq, sql } from "drizzle-orm";
import { auditLogs, db, recapLineStats, recaps, recapUnclassified, users } from "@/lib/db";
import type { RecapStats } from "@/lib/recap";
import type { SaveInput } from "./validation";

// Executor: db biasa atau transaksi (test memakai transaksi yang di-rollback).
export type Exec = Pick<typeof db, "select" | "insert" | "delete">;

export type AuditAction = "recap.save" | "recap.save_duplicate" | "recap.delete" | "recap.export";

// Tanpa data pribadi: hanya id pelaku, aksi, id objek, dan meta kecil (tanggal dan rentang jam).
export async function writeAudit(
  exec: Exec,
  e: { userId: string; action: AuditAction; entityId: string; meta?: Record<string, unknown> },
) {
  await exec.insert(auditLogs).values({
    userId: e.userId,
    action: e.action,
    entityType: "recap",
    entityId: e.entityId,
    meta: e.meta ?? null,
  });
}

// Menyimpan snapshot dari hasil computeRecap. Panggil di dalam transaksi.
export async function insertRecap(
  exec: Exec,
  p: { userId: string; input: SaveInput; fileHash: string; stats: RecapStats },
): Promise<string> {
  const { input, stats } = p;
  const [row] = await exec
    .insert(recaps)
    .values({
      createdBy: p.userId,
      dataDateFrom: input.dataDateFrom,
      dataDateTo: input.dataDateTo,
      startTime: input.startTime,
      endTime: input.endTime,
      note: input.note,
      fileHash: p.fileHash,
      totalHadir: stats.totalHadir,
      hadirJakarta: stats.hadirJakarta,
      hadirKarawang: stats.hadirKarawang,
      hadirBelumDitentukan: stats.hadirBelumDitentukan,
      totalSecurity: stats.totalSecurity,
      securityJakarta: stats.securityJakarta,
      securityKarawang: stats.securityKarawang,
      securityBelumDitentukan: stats.securityBelumDitentukan,
      multiLineCount: stats.multiLine.length,
    })
    .returning({ id: recaps.id });
  const recapId = row.id;
  if (stats.lineStats.length > 0) {
    await exec.insert(recapLineStats).values(
      stats.lineStats.map((l, i) => ({ recapId, position: i, lineName: l.lineName, total: l.total })),
    );
  }
  if (stats.unknownDoors.length > 0) {
    await exec.insert(recapUnclassified).values(
      stats.unknownDoors.map((u) => ({
        recapId,
        source: u.source,
        doorName: u.doorName,
        taps: u.taps,
        people: u.people,
      })),
    );
  }
  return recapId;
}

export type DuplicateInfo = {
  id: string;
  createdAt: string;
  creatorName: string | null;
  startTime: string;
  endTime: string;
  sameRange: boolean;
};

// Rentang tanggal data, hanya diisi bila rekap memakai filter tanggal (shift malam lintas tanggal).
export type DateRange = { from: string; to: string };

// Rekap dengan hash CSV yang sama. Yang berentang jam sama persis didahulukan, lalu yang terbaru.
export async function findDuplicate(
  exec: Exec,
  fileHash: string,
  startTime: string,
  endTime: string,
  dates?: DateRange,
): Promise<DuplicateInfo | null> {
  const rows = await exec
    .select({
      id: recaps.id,
      createdAt: recaps.createdAt,
      creatorName: users.name,
      startTime: recaps.startTime,
      endTime: recaps.endTime,
      dataDateFrom: recaps.dataDateFrom,
      dataDateTo: recaps.dataDateTo,
    })
    .from(recaps)
    .leftJoin(users, eq(recaps.createdBy, users.id))
    .where(eq(recaps.fileHash, fileHash))
    .orderBy(desc(recaps.createdAt));
  if (rows.length === 0) return null;
  // Dengan filter tanggal, CSV yang sama dengan jam sama tetapi tanggal berbeda adalah rekap yang berbeda.
  const same_ = (r: (typeof rows)[number]) =>
    r.startTime === startTime &&
    r.endTime === endTime &&
    (!dates || (r.dataDateFrom === dates.from && r.dataDateTo === dates.to));
  const toInfo = (r: (typeof rows)[number]): DuplicateInfo => ({
    id: r.id,
    createdAt: r.createdAt.toISOString(),
    creatorName: r.creatorName,
    startTime: r.startTime,
    endTime: r.endTime,
    sameRange: same_(r),
  });
  const same = rows.find(same_);
  return toInfo(same ?? rows[0]);
}

export const LIST_LIMIT = 2000;

// Daftar untuk tabel history. Agregat (jumlah door tak dikenal) lewat join + count, kolom berawalan tabel.
export async function listRecaps(exec: Exec) {
  const rows = await exec
    .select({
      id: recaps.id,
      dataDateFrom: recaps.dataDateFrom,
      dataDateTo: recaps.dataDateTo,
      startTime: recaps.startTime,
      endTime: recaps.endTime,
      note: recaps.note,
      totalHadir: recaps.totalHadir,
      hadirJakarta: recaps.hadirJakarta,
      hadirKarawang: recaps.hadirKarawang,
      hadirBelumDitentukan: recaps.hadirBelumDitentukan,
      totalSecurity: recaps.totalSecurity,
      createdBy: recaps.createdBy,
      creatorName: users.name,
      createdAt: recaps.createdAt,
      unclassifiedDoors: sql<number>`count(${recapUnclassified.id})::int`,
    })
    .from(recaps)
    .leftJoin(users, eq(recaps.createdBy, users.id))
    .leftJoin(recapUnclassified, eq(recapUnclassified.recapId, recaps.id))
    .groupBy(recaps.id, users.name)
    .orderBy(desc(recaps.createdAt))
    .limit(LIST_LIMIT);
  return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
}
export type RecapListRow = Awaited<ReturnType<typeof listRecaps>>[number];

export async function listCreators(exec: Exec) {
  return exec
    .select({ id: users.id, name: users.name })
    .from(recaps)
    .innerJoin(users, eq(recaps.createdBy, users.id))
    .groupBy(users.id, users.name)
    .orderBy(asc(users.name));
}

export async function getRecapDetail(exec: Exec, id: string) {
  const [head] = await exec
    .select({
      id: recaps.id,
      dataDateFrom: recaps.dataDateFrom,
      dataDateTo: recaps.dataDateTo,
      startTime: recaps.startTime,
      endTime: recaps.endTime,
      note: recaps.note,
      totalHadir: recaps.totalHadir,
      hadirJakarta: recaps.hadirJakarta,
      hadirKarawang: recaps.hadirKarawang,
      hadirBelumDitentukan: recaps.hadirBelumDitentukan,
      totalSecurity: recaps.totalSecurity,
      securityJakarta: recaps.securityJakarta,
      securityKarawang: recaps.securityKarawang,
      securityBelumDitentukan: recaps.securityBelumDitentukan,
      multiLineCount: recaps.multiLineCount,
      creatorName: users.name,
      createdAt: recaps.createdAt,
    })
    .from(recaps)
    .leftJoin(users, eq(recaps.createdBy, users.id))
    .where(eq(recaps.id, id));
  if (!head) return null;
  const lineStats = await exec
    .select({ lineName: recapLineStats.lineName, total: recapLineStats.total })
    .from(recapLineStats)
    .where(eq(recapLineStats.recapId, id))
    .orderBy(asc(recapLineStats.position));
  const unclassified = await exec
    .select({
      source: recapUnclassified.source,
      doorName: recapUnclassified.doorName,
      taps: recapUnclassified.taps,
      people: recapUnclassified.people,
    })
    .from(recapUnclassified)
    .where(eq(recapUnclassified.recapId, id))
    .orderBy(desc(recapUnclassified.taps), asc(recapUnclassified.doorName));
  return { ...head, createdAt: head.createdAt.toISOString(), lineStats, unclassified };
}
export type RecapDetail = NonNullable<Awaited<ReturnType<typeof getRecapDetail>>>;

// Hapus permanen (cascade ke tabel anak). Mengembalikan meta untuk audit, atau null bila tidak ada.
export async function deleteRecapRow(exec: Exec, id: string) {
  const rows = await exec
    .delete(recaps)
    .where(eq(recaps.id, id))
    .returning({
      id: recaps.id,
      dataDateFrom: recaps.dataDateFrom,
      dataDateTo: recaps.dataDateTo,
      startTime: recaps.startTime,
      endTime: recaps.endTime,
    });
  return rows[0] ?? null;
}
