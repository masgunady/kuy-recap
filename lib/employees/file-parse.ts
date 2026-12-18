// Membaca file unggahan (CSV atau xlsx) menjadi matriks string. Tanpa akses DB.
import Papa from "papaparse";
import { ImportFormatError, MAX_IMPORT_BYTES } from "./import";

export function parseCsvText(text: string): string[][] {
  const clean = text.replace(/^﻿/, "");
  const r = Papa.parse<string[]>(clean, { skipEmptyLines: false });
  return r.data;
}

type CellValue = unknown;

// Nilai sel exceljs bisa berupa angka, string, rich text, formula, atau hyperlink.
export function cellToString(v: CellValue): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "object") {
    const o = v as { richText?: { text: string }[]; result?: unknown; text?: unknown };
    if (Array.isArray(o.richText)) return o.richText.map((t) => t.text).join("");
    if ("result" in o) return cellToString(o.result);
    if ("text" in o) return cellToString(o.text);
  }
  return String(v);
}

async function parseXlsx(buf: ArrayBuffer): Promise<string[][]> {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buf);
  } catch {
    throw new ImportFormatError("File xlsx tidak bisa dibaca. Pastikan formatnya .xlsx yang valid.");
  }
  // Pakai sheet BIOSTAR bila ada (format daftar Div Pam K3L), selain itu sheet pertama.
  const ws = wb.getWorksheet("BIOSTAR") ?? wb.worksheets[0];
  if (!ws) throw new ImportFormatError("File xlsx tidak punya sheet.");
  const rows: string[][] = [];
  const width = ws.columnCount;
  ws.eachRow({ includeEmpty: true }, (row, n) => {
    const out: string[] = [];
    for (let c = 1; c <= width; c++) out[c - 1] = cellToString(row.getCell(c).value);
    rows[n - 1] = out;
  });
  return Array.from(rows, (r) => r ?? []);
}

export async function parseUpload(file: { name: string; size: number; arrayBuffer(): Promise<ArrayBuffer> }): Promise<string[][]> {
  if (file.size === 0) throw new ImportFormatError("File kosong.");
  if (file.size > MAX_IMPORT_BYTES) throw new ImportFormatError("File terlalu besar (maksimal 2 MB).");
  const name = file.name.toLowerCase();
  const buf = await file.arrayBuffer();
  if (name.endsWith(".csv")) return parseCsvText(new TextDecoder("utf-8").decode(buf));
  if (name.endsWith(".xlsx")) return parseXlsx(buf);
  throw new ImportFormatError("Format file tidak didukung. Gunakan .csv atau .xlsx.");
}
