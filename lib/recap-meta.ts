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
