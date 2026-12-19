// Metadata CSV rekap (murni, tanpa I/O). Terpisah dari computeRecap supaya aturan hitung tidak tersentuh.
import Papa from "papaparse";
import { toSortKey } from "./recap";

export type DataDates = { from: string; to: string }; // YYYY-MM-DD

// Tanggal terawal dan terakhir dari semua timestamp di kedua CSV (FR: kolom "Event timestamp",
// Biostar tanpa header: kolom pertama). Null bila tidak ada timestamp yang terbaca.
export function extractDataDates(frCsv: string, biostarCsv: string): DataDates | null {
  const keys: string[] = [];
  const fr = Papa.parse<Record<string, string>>(frCsv, { header: true, skipEmptyLines: true });
  for (const row of fr.data) keys.push(toSortKey(row["Event timestamp"] ?? ""));
  const bio = Papa.parse<string[]>(biostarCsv, { header: false, skipEmptyLines: true });
  for (const row of bio.data) keys.push(toSortKey(row[0] ?? ""));
  let min = "";
  let max = "";
  for (const k of keys) {
    if (!k) continue;
    if (!min || k < min) min = k;
    if (!max || k > max) max = k;
  }
  if (!min) return null;
  const fmt = (k: string) => `${k.slice(0, 4)}-${k.slice(4, 6)}-${k.slice(6, 8)}`;
  return { from: fmt(min), to: fmt(max) };
}

export type SkippedRows = { fr: number; biostar: number };

// Baris CSV yang strukturnya rusak sehingga computeRecap melewatinya tanpa pesan (mis. editor CSV membungkus
// seluruh baris berkoma dengan kutip, jadi hanya satu kolom). Hanya menghitung, tidak mengubah hasil rekap.
// FR: baris tanpa kolom Side, Door, atau Event timestamp. Biostar: baris dengan kurang dari 5 kolom.
// Dihitung dari seluruh berkas, tanpa memandang rentang jam.
export function countSkippedRows(frCsv: string, biostarCsv: string): SkippedRows {
  const fr = Papa.parse<Record<string, string>>(frCsv, { header: true, skipEmptyLines: true });
  const frBad = fr.data.filter(
    (r) => r["Side"] === undefined || r["Door"] === undefined || r["Event timestamp"] === undefined,
  ).length;
  const bio = Papa.parse<string[]>(biostarCsv, { header: false, skipEmptyLines: true });
  const bioBad = bio.data.filter((r) => r.length < 5).length;
  return { fr: frBad, biostar: bioBad };
}
