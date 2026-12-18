// Ekspor satu rekap ke xlsx: Ringkasan, Per Line, Door tak dikenal. Tanpa data pribadi.
import ExcelJS from "exceljs";
import type { RecapDetail } from "./queries";
import { formatDataDate } from "./sort";

export async function buildRecapWorkbook(d: RecapDetail): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();

  const sum = wb.addWorksheet("Ringkasan");
  sum.columns = [{ width: 34 }, { width: 18 }];
  const rows: [string, string | number][] = [
    ["Tanggal data", formatDataDate(d.dataDateFrom, d.dataDateTo)],
    ["Rentang jam", `${d.startTime} s/d ${d.endTime}`],
    ["Catatan", d.note ?? ""],
    ["Disimpan oleh", d.creatorName ?? "-"],
    ["Waktu simpan", d.createdAt],
    ["", ""],
    ["Total pegawai masuk", d.totalHadir],
    ["  Jakarta", d.hadirJakarta],
    ["  Karawang", d.hadirKarawang],
    ["  Belum ditentukan", d.hadirBelumDitentukan],
    ["Divisi Pengamanan", d.totalSecurity],
    ["  Jakarta", d.securityJakarta],
    ["  Karawang", d.securityKarawang],
    ["  Belum ditentukan", d.securityBelumDitentukan],
    ["Orang di lebih dari satu Line", d.multiLineCount],
  ];
  for (const r of rows) sum.addRow(r);

  const lines = wb.addWorksheet("Per Line");
  lines.columns = [
    { header: "No", width: 6 },
    { header: "Area / Line", width: 32 },
    { header: "Jumlah Pegawai", width: 18 },
  ];
  d.lineStats.forEach((l, i) => lines.addRow([i + 1, l.lineName, l.total]));
  lines.addRow(["", "Total", d.totalHadir]);
  lines.getRow(1).font = { bold: true };

  const doors = wb.addWorksheet("Door tak dikenal");
  doors.columns = [
    { header: "Sumber", width: 12 },
    { header: "Nama door", width: 44 },
    { header: "Tap", width: 10 },
    { header: "Orang", width: 10 },
  ];
  for (const u of d.unclassified) doors.addRow([u.source, u.doorName, u.taps, u.people]);
  doors.getRow(1).font = { bold: true };

  return Buffer.from(await wb.xlsx.writeBuffer());
}
