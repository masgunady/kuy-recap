// Pengurutan tabel device dan Line (murni, tanpa I/O).
import { compareNumber, compareText, sortRows, type Comparators, type Sort } from "../table-sort";

export type DeviceSortKey = "source" | "doorName" | "doorKey" | "lineName" | "ip" | "status";
export type LineSortKey = "name" | "site" | "activeDevices" | "status";
export type DeviceSort = Sort<DeviceSortKey>;
export type LineSort = Sort<LineSortKey>;

type DeviceRow = {
  source: string;
  doorName: string;
  doorKey: string;
  lineName: string;
  ip: string | null;
  isActive: boolean;
};
type LineRow = { name: string; site: string; activeDevices: number; isActive: boolean };

// IP dibandingkan per oktet (10.0.0.9 < 10.0.0.10). IP kosong selalu di akhir.
function compareIp(a: string | null, b: string | null, dir: number): number {
  if (!a || !b) return a === b ? 0 : !a ? 1 : -1;
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < 4; i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d * dir;
  }
  return 0;
}

const byActive = (a: { isActive: boolean }, b: { isActive: boolean }, dir: number) =>
  (Number(b.isActive) - Number(a.isActive)) * dir; // asc: aktif dulu

const deviceComparators: Comparators<DeviceRow, DeviceSortKey> = {
  source: (a, b, dir) => compareText(a.source, b.source, dir),
  doorName: (a, b, dir) => compareText(a.doorName, b.doorName, dir),
  doorKey: (a, b, dir) => compareText(a.doorKey, b.doorKey, dir),
  lineName: (a, b, dir) => compareText(a.lineName, b.lineName, dir),
  ip: (a, b, dir) => compareIp(a.ip, b.ip, dir),
  status: byActive,
};

const SITE_RANK: Record<string, number> = { JAKARTA: 0, KARAWANG: 1, BELUM_DITENTUKAN: 2 };

const lineComparators: Comparators<LineRow, LineSortKey> = {
  name: (a, b, dir) => compareText(a.name, b.name, dir),
  site: (a, b, dir) => compareNumber(SITE_RANK[a.site] ?? 9, SITE_RANK[b.site] ?? 9, dir),
  activeDevices: (a, b, dir) => compareNumber(a.activeDevices, b.activeDevices, dir),
  status: byActive,
};

export const sortDevices = <T extends DeviceRow>(rows: readonly T[], sort: DeviceSort): T[] =>
  sortRows(rows, sort, deviceComparators as Comparators<T, DeviceSortKey>);

export const sortLines = <T extends LineRow>(rows: readonly T[], sort: LineSort): T[] =>
  sortRows(rows, sort, lineComparators as Comparators<T, LineSortKey>);
