// Kunci pencocokan nama door (perangkat absensi) antara CSV dan spreadsheet.
// Nama door di CSV dan di Google Sheets bisa berbeda spasi (spasi ganda, spasi di ujung,
// "DEPJUL" vs "DEP JUL") atau huruf besar/kecil, sehingga dibandingkan setelah dinormalisasi.
export function doorKey(name: string | undefined | null): string {
  if (!name) return "";
  return name.replace(/\s+/g, "").toUpperCase();
}
