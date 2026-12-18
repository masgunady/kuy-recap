"use server";

import { and, asc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, devices, lines } from "@/lib/db";
import { requireAccess, denialMessage } from "@/lib/auth/guard";
import { parseDeviceInput, parseLineInput } from "@/lib/devices/validation";

// Semua action di file ini memanggil requireAccess("manage_devices") lebih dulu (hanya admin).
export type ActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; error: string };

const DB_ERROR = "Gagal menyimpan ke database. Coba lagi.";

async function guard(): Promise<{ ok: true } | { ok: false; error: string }> {
  const access = await requireAccess("manage_devices");
  return access.ok ? { ok: true } : { ok: false, error: denialMessage(access) };
}

function isUniqueViolation(e: unknown): boolean {
  const code = (e as { code?: string; cause?: { code?: string } })?.code
    ?? (e as { cause?: { code?: string } })?.cause?.code;
  return code === "23505";
}

function fail(e: unknown, duplicateMessage: string): { ok: false; error: string } {
  if (isUniqueViolation(e)) return { ok: false, error: duplicateMessage };
  console.error("Aksi device gagal:", e);
  return { ok: false, error: DB_ERROR };
}

const DUP_LINE = "Nama Line sudah dipakai.";
const DUP_DEVICE =
  "Device dengan kunci yang sama sudah ada (mungkin nonaktif). Cek halaman Device, lalu aktifkan atau ubah.";

export async function createLineAction(raw: unknown): Promise<ActionResult> {
  const g = await guard();
  if (!g.ok) return g;
  const p = parseLineInput(raw);
  if (!p.ok) return p;
  try {
    await db.insert(lines).values(p.data);
    revalidatePath("/devices");
    return { ok: true };
  } catch (e) {
    return fail(e, DUP_LINE);
  }
}

export async function updateLineAction(id: string, raw: unknown): Promise<ActionResult> {
  const g = await guard();
  if (!g.ok) return g;
  const p = parseLineInput(raw);
  if (!p.ok) return p;
  try {
    const res = await db.update(lines).set(p.data).where(eq(lines.id, id)).returning({ id: lines.id });
    if (res.length === 0) return { ok: false, error: "Line tidak ditemukan." };
    revalidatePath("/devices");
    return { ok: true };
  } catch (e) {
    return fail(e, DUP_LINE);
  }
}

// Nonaktifkan, bukan hapus. Line yang masih punya device aktif tidak boleh dinonaktifkan.
export async function setLineActiveAction(id: string, isActive: boolean): Promise<ActionResult> {
  const g = await guard();
  if (!g.ok) return g;
  try {
    if (!isActive) {
      const stillActive = await db
        .select({ id: devices.id })
        .from(devices)
        .where(and(eq(devices.lineId, id), eq(devices.isActive, true)))
        .limit(1);
      if (stillActive.length > 0)
        return {
          ok: false,
          error: "Line masih punya device aktif. Pindahkan atau nonaktifkan device-nya dulu.",
        };
    }
    const res = await db.update(lines).set({ isActive }).where(eq(lines.id, id)).returning({ id: lines.id });
    if (res.length === 0) return { ok: false, error: "Line tidak ditemukan." };
    revalidatePath("/devices");
    return { ok: true };
  } catch (e) {
    return fail(e, DB_ERROR);
  }
}

// Line harus ada dan aktif sebelum device dipasang ke sana.
async function lineIsUsable(lineId: string): Promise<boolean> {
  const [l] = await db.select({ isActive: lines.isActive }).from(lines).where(eq(lines.id, lineId));
  return !!l?.isActive;
}

export async function createDeviceAction(raw: unknown): Promise<ActionResult> {
  const g = await guard();
  if (!g.ok) return g;
  const p = parseDeviceInput(raw);
  if (!p.ok) return p;
  try {
    if (!(await lineIsUsable(p.data.lineId)))
      return { ok: false, error: "Line tidak ditemukan atau nonaktif." };
    await db.insert(devices).values(p.data);
    revalidatePath("/devices");
    return { ok: true };
  } catch (e) {
    return fail(e, DUP_DEVICE);
  }
}

export async function updateDeviceAction(id: string, raw: unknown): Promise<ActionResult> {
  const g = await guard();
  if (!g.ok) return g;
  const p = parseDeviceInput(raw);
  if (!p.ok) return p;
  try {
    if (!(await lineIsUsable(p.data.lineId)))
      return { ok: false, error: "Line tidak ditemukan atau nonaktif." };
    const res = await db.update(devices).set(p.data).where(eq(devices.id, id)).returning({ id: devices.id });
    if (res.length === 0) return { ok: false, error: "Device tidak ditemukan." };
    revalidatePath("/devices");
    return { ok: true };
  } catch (e) {
    return fail(e, DUP_DEVICE);
  }
}

export async function setDeviceActiveAction(id: string, isActive: boolean): Promise<ActionResult> {
  const g = await guard();
  if (!g.ok) return g;
  try {
    const res = await db.update(devices).set({ isActive }).where(eq(devices.id, id)).returning({ id: devices.id });
    if (res.length === 0) return { ok: false, error: "Device tidak ditemukan." };
    revalidatePath("/devices");
    return { ok: true };
  } catch (e) {
    return fail(e, DB_ERROR);
  }
}

// Daftar Line aktif untuk form "tambah dari peringatan".
export async function listActiveLinesAction(): Promise<
  ActionResult<{ id: string; name: string; site: string }[]>
> {
  const g = await guard();
  if (!g.ok) return g;
  try {
    const rows = await db
      .select({ id: lines.id, name: lines.name, site: lines.site })
      .from(lines)
      .where(eq(lines.isActive, true))
      .orderBy(asc(lines.name));
    return { ok: true, data: rows };
  } catch (e) {
    console.error("Gagal membaca daftar Line:", e);
    return { ok: false, error: "Gagal membaca daftar Line dari database." };
  }
}

// Dipanggil dari peringatan di halaman rekap: nama door dan sumber datang dari CSV,
// admin hanya memilih Line.
export async function addDeviceFromWarningAction(raw: {
  source: unknown;
  doorName: unknown;
  lineId: unknown;
}): Promise<ActionResult> {
  const g = await guard();
  if (!g.ok) return g;
  return createDeviceAction({ source: raw.source, doorName: raw.doorName, lineId: raw.lineId });
}
