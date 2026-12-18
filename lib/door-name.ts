// Kunci pencocokan nama door (perangkat absensi) antara CSV dan spreadsheet.
// Nama door di CSV dan di Google Sheets bisa berbeda spasi (spasi ganda, spasi di ujung,
// "DEPJUL" vs "DEP JUL") atau huruf besar/kecil, sehingga dibandingkan setelah dinormalisasi.
export function doorKey(name: string | undefined | null): string {
  if (!name) return "";
  return name.replace(/\s+/g, "").toUpperCase();
}

// Kunci pencarian device dari nama door di CSV. Aturannya sama dengan kunci yang disimpan di tabel devices:
// FR -> kode Fnnn di dalam kurung, Biostar -> nama lokasi tanpa [nn], dinormalisasi.
export function lookupKey(source: "FR" | "BIOSTAR", csvDoorName: string): string {
  if (source === "FR") {
    const m = csvDoorName.match(/\((F\d{3})\)\s*$/i);
    return m ? m[1].toUpperCase() : doorKey(csvDoorName);
  }
  return doorKey(csvDoorName.trim().replace(/^\[\d+\]\s*/, ""));
}

// Kunci cadangan di peta door -> Line: `${source}:${kunci device}`.
export function deviceMapKey(source: "FR" | "BIOSTAR", csvDoorName: string): string {
  return `${source}:${lookupKey(source, csvDoorName)}`;
}
