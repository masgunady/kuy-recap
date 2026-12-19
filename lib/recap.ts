import Papa from "papaparse";
import { normalizeNik } from "./nik-normalizer";
import { deviceMapKey, doorKey } from "./door-name";

export const UNCLASSIFIED_LINE = "Belum Terklasifikasi";

// Mengecek apakah jam absensi masuk dalam rentang waktu yang dipilih.
// Hanya HH:MM yang dibandingkan (detik diabaikan, batas akhir inklusif).
// start > end dianggap shift malam. Tanggal tidak difilter.
export function checkTimeRange(
  timestamp: string,
  startTime: string,
  endTime: string,
): boolean {
  if (!timestamp || !startTime || !endTime) return true;

  const parts = timestamp.trim().split(/\s+/);
  const timePart = parts.length > 1 ? parts[1] : parts[0];
  if (!timePart || !timePart.includes(":")) return true;

  const timeSplit = timePart.split(":");
  const currentHHMM = `${timeSplit[0].padStart(2, "0")}:${timeSplit[1].padStart(2, "0")}`;

  if (startTime <= endTime) {
    return currentHHMM >= startTime && currentHHMM <= endTime;
  }
  return currentHHMM >= startTime || currentHHMM <= endTime;
}

// Rentang lintas tanggal (shift malam): mis. 2026-12-19 22:00 sampai 2026-12-20 02:00. Dibandingkan sebagai
// timestamp lengkap sampai menit (detik diabaikan, batas akhir inklusif). Timestamp yang tak terbaca
// diperlakukan seperti checkTimeRange (lolos). Tanggal berformat YYYY-MM-DD.
export function checkDateTimeRange(
  timestamp: string,
  startDate: string,
  startTime: string,
  endDate: string,
  endTime: string,
): boolean {
  const key = toSortKey(timestamp ?? "");
  if (!key) return true;
  const digits = (d: string, t: string) => `${d.replace(/-/g, "")}${t.replace(":", "")}`;
  const minute = key.slice(0, 12); // YYYYMMDDHHMM
  return minute >= digits(startDate, startTime) && minute <= digits(endDate, endTime);
}

export type Tap = {
  time: string;
  sortKey: string;
  source: "FR" | "Biostar";
  door: string;
  lineName: string;
};

export type PersonRecord = { nik: string; name: string; taps: Tap[] };

export type MultiLinePerson = {
  nik: string;
  name: string;
  finalLine: string;
  isSecurity: boolean;
  taps: Omit<Tap, "sortKey">[];
};

export type Site = "JAKARTA" | "KARAWANG" | "BELUM_DITENTUKAN";

// Door yang lolos filter masuk dan jam tetapi tidak ada di master device.
export type UnknownDoor = {
  source: "FR" | "BIOSTAR";
  doorName: string;
  taps: number;
  people: number;
};

export type MobileUsage = { source: "FR" | "BIOSTAR"; doorName: string; taps: number; people: number };

export type RecapStats = {
  totalHadir: number;
  hadirJakarta: number;
  hadirKarawang: number;
  // Orang yang Line finalnya tak terpetakan atau ber-site BELUM_DITENTUKAN. Tidak dihitung Karawang.
  hadirBelumDitentukan: number;
  totalSecurity: number;
  securityJakarta: number;
  securityKarawang: number;
  securityBelumDitentukan: number;
  unknownDoors: UnknownDoor[];
  // Perangkat bergerak (mis. Reader Mobile) yang punya tap masuk dalam rentang. Kosong bila tidak ada.
  mobileUsage: MobileUsage[];
  lineStats: { lineName: string; total: number }[];
  multiLine: MultiLinePerson[];
};

// FR: "16/12/2026 07:49:18", Biostar: "2026-12-16 07:49:18".
// Diubah ke "YYYYMMDDHHMMSS" supaya bisa dibandingkan antar-mesin.
export function toSortKey(timestamp: string): string {
  const m = (timestamp ?? "")
    .trim()
    .match(/^(\d{1,4})[/-](\d{1,2})[/-](\d{1,4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return "";
  const [, a, b, c] = m;
  const [y, mo, d] = a.length === 4 ? [a, b, c] : [c, b, a];
  const pad = (v: string | undefined, n: number) => (v ?? "0").padStart(n, "0");
  return `${pad(y, 4)}${pad(mo, 2)}${pad(d, 2)}${pad(m[4], 2)}${pad(m[5], 2)}${pad(m[6], 2)}`;
}

// Urut naik menurut waktu. Jika waktu sama: Biostar dulu lalu FR (FR menang
// sebagai tap "terakhir"), lalu nama Line agar hasil selalu konsisten.
export function compareTaps(a: Tap, b: Tap): number {
  if (a.sortKey !== b.sortKey) return a.sortKey < b.sortKey ? -1 : 1;
  if (a.source !== b.source) return a.source === "FR" ? 1 : -1;
  return a.lineName.localeCompare(b.lineName);
}

export const FR_REQUIRED_COLUMNS = [
  "Side",
  "NIK (Cardholder)",
  "Event timestamp",
  "Door",
] as const;

export class CsvFormatError extends Error {}

export type RecapInput = {
  frCsv: string;
  biostarCsv: string;
  startTime: string;
  endTime: string;
  securityNiks: ReadonlySet<string>;
  // kunci = doorKey(nama door), nilai = nama Line
  // Kunci cadangan `${source}:${kunci device}` (lihat deviceMapKey) juga diterima.
  doorToLine: Readonly<Record<string, string>>;
  // nama Line -> Site. Line yang tidak ada di sini memakai aturan lama (nama mengandung JAKARTA).
  lineSites?: Readonly<Record<string, Site>>;
  // Opsional. Bila startDate dan endDate (YYYY-MM-DD) keduanya diisi, filter memakai timestamp lengkap
  // (shift malam lintas tanggal). Bila kosong: perilaku lama (hanya jam, tanggal tidak difilter).
  startDate?: string;
  endDate?: string;
  // Opsional. Kunci perangkat bergerak (doorKey dan `${source}:${kunci device}`), dan Line tempat tap-nya
  // dihitung dalam rekap ini. Tanpa mobileLine, perangkat bergerak memakai Line di master (perilaku lama).
  mobileKeys?: ReadonlySet<string>;
  mobileLine?: string;
};

// Site sebuah Line. "Belum Terklasifikasi" (door tak dikenal) selalu BELUM_DITENTUKAN.
export function siteOfLine(
  lineName: string,
  lineSites?: Readonly<Record<string, Site>>,
): Site {
  if (lineName === UNCLASSIFIED_LINE) return "BELUM_DITENTUKAN";
  const explicit = lineSites?.[lineName];
  if (explicit) return explicit;
  return lineName.toUpperCase().includes("JAKARTA") ? "JAKARTA" : "KARAWANG";
}

const BIOSTAR_VALID_STATUSES = ["Verify Success", "Verify Success(Card Only)"];

// Fungsi murni: tanpa I/O. Melempar CsvFormatError jika format CSV tidak dikenali.
export function computeRecap(input: RecapInput): RecapStats {
  const { startTime, endTime, securityNiks, doorToLine } = input;
  const ranged = !!input.startDate && !!input.endDate;
  const inRange = (ts: string) =>
    ranged
      ? checkDateTimeRange(ts, input.startDate!, startTime, input.endDate!, endTime)
      : checkTimeRange(ts, startTime, endTime);
  const mobile = new Map<string, MobileUsage & { niks: Set<string> }>();

  // Setiap orang hanya dihitung di SATU Line: Line dari tap masuk terakhirnya.
  const people = new Map<string, PersonRecord>();
  const unknown = new Map<string, UnknownDoor & { niks: Set<string> }>();

  function addTap(
    doorName: string,
    nik: string,
    name: string,
    timestamp: string,
    source: "FR" | "Biostar",
  ) {
    if (!doorName || !nik) return;
    const dbSource = source === "FR" ? "FR" : "BIOSTAR";
    const isMobile =
      !!input.mobileKeys &&
      (input.mobileKeys.has(doorKey(doorName)) || input.mobileKeys.has(deviceMapKey(dbSource, doorName)));
    if (isMobile) {
      const k = deviceMapKey(dbSource, doorName);
      let m = mobile.get(k);
      if (!m) {
        m = { source: dbSource, doorName, taps: 0, people: 0, niks: new Set() };
        mobile.set(k, m);
      }
      m.taps++;
      m.niks.add(nik);
    }
    const known =
      (isMobile && input.mobileLine) ||
      doorToLine[doorKey(doorName)] ||
      doorToLine[deviceMapKey(dbSource, doorName)];
    const lineName = known || UNCLASSIFIED_LINE;
    if (!known) {
      const k = deviceMapKey(dbSource, doorName);
      let u = unknown.get(k);
      if (!u) {
        u = { source: dbSource, doorName, taps: 0, people: 0, niks: new Set() };
        unknown.set(k, u);
      }
      u.taps++;
      u.niks.add(nik);
    }

    let person = people.get(nik);
    if (!person) {
      person = { nik, name: "", taps: [] };
      people.set(nik, person);
    }
    // Nama FR diutamakan, selain itu pakai nama pertama yang ada
    if (name && (!person.name || source === "FR")) person.name = name;
    person.taps.push({
      time: timestamp.trim(),
      sortKey: toSortKey(timestamp),
      source,
      door: doorName,
      lineName,
    });
  }

  // FR
  const parsedFr = Papa.parse<Record<string, string>>(input.frCsv, {
    header: true,
    skipEmptyLines: true,
  });
  const frFields = parsedFr.meta.fields ?? [];
  const missing = FR_REQUIRED_COLUMNS.filter((c) => !frFields.includes(c));
  if (missing.length > 0) {
    throw new CsvFormatError(
      `CSV FR tidak valid: kolom ${missing.join(", ")} tidak ditemukan.`,
    );
  }
  for (const row of parsedFr.data) {
    if (row.Side === "Reader - In" && row["NIK (Cardholder)"]) {
      if (inRange(row["Event timestamp"])) {
        addTap(
          row["Door"]?.trim(),
          normalizeNik(row["NIK (Cardholder)"]),
          `${row["First name"] ?? ""} ${row["Last name"] ?? ""}`.trim(),
          row["Event timestamp"],
          "FR",
        );
      }
    }
  }

  // Biostar (tanpa header): [0] waktu, [1] door, [2] status, [3] arah, [4] NIK, [5] nama
  const parsedBiostar = Papa.parse<string[]>(input.biostarCsv, {
    header: false,
    skipEmptyLines: true,
  });
  const biostarRows = parsedBiostar.data;
  if (biostarRows.length > 0 && !biostarRows.some((r) => r.length >= 5)) {
    throw new CsvFormatError(
      "CSV Biostar tidak valid: baris harus punya minimal 5 kolom (waktu, door, status, arah, NIK).",
    );
  }
  for (const row of biostarRows) {
    if (
      row.length >= 5 &&
      BIOSTAR_VALID_STATUSES.includes(row[2]?.trim()) &&
      row[3]?.trim().toLowerCase() === "masuk" &&
      row[4]?.trim()
    ) {
      if (inRange(row[0])) {
        addTap(
          row[1]?.trim(),
          normalizeNik(row[4]?.trim()),
          row[5]?.trim() ?? "",
          row[0],
          "Biostar",
        );
      }
    }
  }

  const stats = aggregate(people, securityNiks, input.lineSites);
  stats.unknownDoors = [...unknown.values()]
    .map(({ niks, ...u }) => ({ ...u, people: niks.size }))
    .sort((a, b) => b.taps - a.taps || a.doorName.localeCompare(b.doorName));
  stats.mobileUsage = [...mobile.values()]
    .map(({ niks, ...m }) => ({ ...m, people: niks.size }))
    .sort((a, b) => b.taps - a.taps || a.doorName.localeCompare(b.doorName));
  return stats;
}

export function aggregate(
  people: Map<string, PersonRecord>,
  securityNiks: ReadonlySet<string>,
  lineSites?: Readonly<Record<string, Site>>,
): RecapStats {
  let totalHadir = 0;
  let hadirJakarta = 0;
  let hadirBelum = 0;
  let totalSecurity = 0;
  let securityJakarta = 0;
  let securityBelum = 0;
  const lineCount: Record<string, number> = {};
  const multiLine: MultiLinePerson[] = [];

  for (const person of people.values()) {
    person.taps.sort(compareTaps);
    const finalLine = person.taps[person.taps.length - 1].lineName;
    const site = siteOfLine(finalLine, lineSites);
    const isSecurity = securityNiks.has(person.nik);

    totalHadir++;
    if (site === "JAKARTA") hadirJakarta++;
    else if (site === "BELUM_DITENTUKAN") hadirBelum++;
    if (isSecurity) {
      totalSecurity++;
      if (site === "JAKARTA") securityJakarta++;
      else if (site === "BELUM_DITENTUKAN") securityBelum++;
    }
    lineCount[finalLine] = (lineCount[finalLine] ?? 0) + 1;

    if (new Set(person.taps.map((t) => t.lineName)).size > 1) {
      multiLine.push({
        nik: person.nik,
        name: person.name,
        finalLine,
        isSecurity,
        taps: person.taps.map(({ time, source, door, lineName }) => ({
          time,
          source,
          door,
          lineName,
        })),
      });
    }
  }

  multiLine.sort(
    (a, b) =>
      a.finalLine.localeCompare(b.finalLine) || a.nik.localeCompare(b.nik),
  );

  return {
    totalHadir,
    hadirJakarta,
    hadirKarawang: totalHadir - hadirJakarta - hadirBelum,
    hadirBelumDitentukan: hadirBelum,
    totalSecurity,
    securityJakarta,
    securityKarawang: totalSecurity - securityJakarta - securityBelum,
    securityBelumDitentukan: securityBelum,
    unknownDoors: [],
    mobileUsage: [],
    lineStats: Object.keys(lineCount)
      .map((lineName) => ({ lineName, total: lineCount[lineName] }))
      .sort((a, b) => a.lineName.localeCompare(b.lineName)),
    multiLine,
  };
}
