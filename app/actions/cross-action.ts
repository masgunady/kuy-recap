"use server";

import Papa from "papaparse";
import { getSecurityNiks, getDoorMapping } from "@/lib/google-sheets";
import { normalizeNik } from "@/lib/nik-normalizer";
import { doorKey } from "@/lib/door-name";

// FUNGSI PINTAR: Mengecek apakah jam absensi masuk dalam rentang waktu yang dipilih
function checkTimeRange(
  timestamp: string,
  startTime: string,
  endTime: string,
): boolean {
  if (!timestamp || !startTime || !endTime) return true;

  try {
    const parts = timestamp.trim().split(/\s+/);
    // Waktu biasanya ada di bagian kedua (indeks 1), contoh: "2026-02-27 05:30:00"
    const timePart = parts.length > 1 ? parts[1] : parts[0];
    if (!timePart || !timePart.includes(":")) return true;

    // Ambil format HH:MM agar bisa dibandingkan langsung
    const timeSplit = timePart.split(":");
    const currentHHMM = `${timeSplit[0].padStart(2, "0")}:${timeSplit[1].padStart(2, "0")}`;

    // LOGIKA RENTANG WAKTU
    if (startTime <= endTime) {
      // Shift Normal (contoh: 05:00 sampai 15:00)
      return currentHHMM >= startTime && currentHHMM <= endTime;
    } else {
      // Shift Lintas Hari / Malam (contoh: 21:00 sampai 06:00)
      // Artinya: Waktu di atas 21:00 ATAU di bawah 06:00
      return currentHHMM >= startTime || currentHHMM <= endTime;
    }
  } catch (error) {
    // Jika format waktu hancur, loloskan saja
    return true;
  }
}

type Tap = {
  time: string;
  sortKey: string;
  source: "FR" | "Biostar";
  door: string;
  lineName: string;
};

type PersonRecord = { nik: string; name: string; taps: Tap[] };

export type MultiLinePerson = {
  nik: string;
  name: string;
  finalLine: string;
  isSecurity: boolean;
  taps: Omit<Tap, "sortKey">[];
};

// FR: "16/12/2026 07:49:18", Biostar: "2026-12-16 07:49:18".
// Diubah ke "YYYYMMDDHHMMSS" supaya bisa dibandingkan antar-mesin.
function toSortKey(timestamp: string): string {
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
function compareTaps(a: Tap, b: Tap): number {
  if (a.sortKey !== b.sortKey) return a.sortKey < b.sortKey ? -1 : 1;
  if (a.source !== b.source) return a.source === "FR" ? 1 : -1;
  return a.lineName.localeCompare(b.lineName);
}

export async function processCombinedCsv(formData: FormData) {
  const fileFr = formData.get("fileFr") as File;
  const fileBiostar = formData.get("fileBiostar") as File;
  const startTime = (formData.get("startTime") as string) || "00:00";
  const endTime = (formData.get("endTime") as string) || "23:59";

  if (!fileFr || !fileBiostar)
    return { success: false, error: "Harap upload kedua file" };

  const securityNiksArray = await getSecurityNiks("BIOSTAR");
  const validSecurityNiks = new Set(securityNiksArray);
  const doorToLineMapping = await getDoorMapping();

  // Setiap orang hanya dihitung di SATU Line: Line dari tap masuk terakhirnya.
  // Tujuannya headcount "siapa ada di gedung mana", jadi jumlah per Line = total unik.
  const people = new Map<string, PersonRecord>();

  function processRecord(
    doorName: string,
    nik: string,
    name: string,
    timestamp: string,
    source: "FR" | "Biostar",
  ) {
    if (!doorName || !nik) return;

    const lineName =
      doorToLineMapping[doorKey(doorName)] || "Belum Terklasifikasi";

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

  // BACA FILE FR
  const parsedFr = Papa.parse(await fileFr.text(), {
    header: true,
    skipEmptyLines: true,
  });
  (parsedFr.data as Record<string, string>[]).forEach((row) => {
    if (row.Side === "Reader - In" && row["NIK (Cardholder)"]) {
      // FILTER RENTANG WAKTU
      if (checkTimeRange(row["Event timestamp"], startTime, endTime)) {
        processRecord(
          row["Door"]?.trim(),
          normalizeNik(row["NIK (Cardholder)"]),
          `${row["First name"] ?? ""} ${row["Last name"] ?? ""}`.trim(),
          row["Event timestamp"],
          "FR",
        );
      }
    }
  });

  // BACA FILE BIOSTAR
  const parsedBiostar = Papa.parse(await fileBiostar.text(), {
    header: false,
    skipEmptyLines: true,
  });
  const validStatuses = ["Verify Success", "Verify Success(Card Only)"];
  (parsedBiostar.data as string[][]).forEach((row) => {
    if (
      row.length >= 5 &&
      validStatuses.includes(row[2]?.trim()) &&
      row[3]?.trim().toLowerCase() === "masuk" &&
      row[4]?.trim()
    ) {
      // FILTER RENTANG WAKTU
      if (checkTimeRange(row[0], startTime, endTime)) {
        processRecord(
          row[1]?.trim(),
          normalizeNik(row[4]?.trim()),
          row[5]?.trim() ?? "",
          row[0],
          "Biostar",
        );
      }
    }
  });

  const totalHadir = new Set<string>();
  const hadirJakarta = new Set<string>();
  const hadirKarawang = new Set<string>();
  const totalSecurity = new Set<string>();
  const securityJakarta = new Set<string>();
  const securityKarawang = new Set<string>();
  const lineCount: Record<string, number> = {};
  const multiLine: MultiLinePerson[] = [];

  for (const person of people.values()) {
    person.taps.sort(compareTaps);
    const finalTap = person.taps[person.taps.length - 1];
    const finalLine = finalTap.lineName;
    const isJakarta = finalLine.toUpperCase().includes("JAKARTA");
    const nik = person.nik;

    totalHadir.add(nik);
    if (isJakarta) hadirJakarta.add(nik);
    else hadirKarawang.add(nik);

    if (validSecurityNiks.has(nik)) {
      totalSecurity.add(nik);
      if (isJakarta) securityJakarta.add(nik);
      else securityKarawang.add(nik);
    }

    lineCount[finalLine] = (lineCount[finalLine] ?? 0) + 1;

    const lines = new Set(person.taps.map((t) => t.lineName));
    if (lines.size > 1) {
      multiLine.push({
        nik,
        name: person.name,
        finalLine,
        isSecurity: validSecurityNiks.has(nik),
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

  const lineStats = Object.keys(lineCount)
    .map((line) => ({
      lineName: line,
      total: lineCount[line],
    }))
    .sort((a, b) => a.lineName.localeCompare(b.lineName));

  return {
    success: true,
    stats: {
      totalHadir: totalHadir.size,
      hadirJakarta: hadirJakarta.size,
      hadirKarawang: hadirKarawang.size,
      totalSecurity: totalSecurity.size,
      securityJakarta: securityJakarta.size,
      securityKarawang: securityKarawang.size,
      lineStats,
      multiLine,
    },
  };
}
