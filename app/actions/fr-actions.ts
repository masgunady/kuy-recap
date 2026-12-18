"use server";

import { requireAccess, denialMessage } from "@/lib/auth/guard";
import Papa from "papaparse";
import { getSecurityNiks } from '@/lib/google-sheets'

export async function processFrCsv(formData: FormData) {
  const access = await requireAccess("recap");
  if (!access.ok) return { success: false, error: denialMessage(access) };

  const file = formData.get("file") as File;

  if (!file) {
    return { success: false, error: "File tidak ditemukan" };
  }

  const securityNiksArray = await getSecurityNiks("MORPHO");
  const validSecurityNiks = new Set(securityNiksArray);

  // Membaca file sebagai string untuk di-parse
  const fileText = await file.text();

  const result = Papa.parse(fileText, {
    header: true,
    skipEmptyLines: true,
  });

  const rawData = result.data as Record<string, string>[];

  // 1. Filter hanya EVENT: "Reader - In"
  const readerIn = rawData.filter(
    (row) => row.Side === "Reader - In" && row["NIK (Cardholder)"],
  );

  // Set digunakan untuk mencegah perhitungan duplikat (unik)
  const uniqueNiks = new Set<string>();
  const doorMap: Record<string, Set<string>> = {};

  // 2. Kalkulasi duplikasi per-karyawan dan per-DOOR
  readerIn.forEach((row) => {
    const nik = row["NIK (Cardholder)"];
    const door = row["Door"];

    // Menambah NIK ke perhitungan total seluruh karyawan
    uniqueNiks.add(nik);

    // Menambah NIK ke perhitungan spesifik per-DOOR
    if (door) {
      if (!doorMap[door]) {
        doorMap[door] = new Set<string>();
      }
      doorMap[door].add(nik);
    }
  });

  // 3. Rekap Total
  const totalKaryawan = uniqueNiks.size;

  let totalKaryawanPengamanan = 0;
  uniqueNiks.forEach((nik) => {
    if(validSecurityNiks.has(nik)){
      totalKaryawanPengamanan++
    }
  })

  // Format ke bentuk Array Object untuk di-render oleh tabel shadcn/ui
  const doorStats = Object.keys(doorMap)
    .map((door) => ({
      doorName: door,
      total: doorMap[door].size,
    }))
    .sort((a, b) => a.doorName.localeCompare(b.doorName)); // Urutkan dari pintu terpadat ke tersepi

  return {
    success: true,
    totalKaryawan,
    totalKaryawanPengamanan,
    totalRawRows: rawData.length,
    doorStats,
    previewData: readerIn.slice(0, 5), // Kirim 5 baris pertama sebagai preview tabel
  };
}
