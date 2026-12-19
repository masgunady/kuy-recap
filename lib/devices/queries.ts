import { asc, eq, sql } from "drizzle-orm";
import { db, devices, lines } from "@/lib/db";
import { buildDeviceMaster, type DeviceMaster } from "./master";

// Master untuk rekap: hanya device aktif. Melempar error bila DB gagal (jangan menghasilkan angka 0).
export async function loadDeviceMaster(): Promise<DeviceMaster> {
  try {
    const rows = await db
      .select({
        source: devices.source,
        doorName: devices.doorName,
        doorKey: devices.doorKey,
        lineName: lines.name,
        lineSite: lines.site,
        isMobile: devices.isMobile,
      })
      .from(devices)
      .innerJoin(lines, eq(devices.lineId, lines.id))
      .where(eq(devices.isActive, true));
    return buildDeviceMaster(rows);
  } catch (error) {
    console.error("Gagal membaca master perangkat:", error);
    throw new Error("Gagal membaca data perangkat dari database. Rekap dibatalkan.");
  }
}

export async function listLines() {
  return db
    .select({
      id: lines.id,
      name: lines.name,
      site: lines.site,
      isActive: lines.isActive,
      // "lines"."id" harus diberi awalan tabel: tanpa itu Drizzle menulis "id" saja, yang di dalam subquery
      // dibaca sebagai devices.id (hasil selalu 0).
      activeDevices: sql<number>`(select count(*)::int from ${devices} where ${devices.lineId} = "lines"."id" and ${devices.isActive})`,
    })
    .from(lines)
    .orderBy(asc(lines.name));
}

export async function listDevices() {
  return db
    .select({
      id: devices.id,
      source: devices.source,
      doorName: devices.doorName,
      doorKey: devices.doorKey,
      deviceCode: devices.deviceCode,
      deviceId: devices.deviceId,
      ip: devices.ip,
      isMobile: devices.isMobile,
      lineId: devices.lineId,
      lineName: lines.name,
      isActive: devices.isActive,
    })
    .from(devices)
    .innerJoin(lines, eq(devices.lineId, lines.id))
    .orderBy(asc(devices.source), asc(devices.doorName));
}
