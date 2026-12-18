// Migrasi sekali jalan: Google Sheets (BIOSTAR, PERANGKAT) -> Postgres.
// Dry-run secara default. Tambahkan --apply untuk menulis ke database. Idempotent (upsert).
import { config } from "dotenv";
import { google } from "googleapis";
import {
  parseDevices,
  parseEmployees,
  siteOfLine,
  UNDETERMINED_LINE,
} from "../lib/db/import-parse";

config({ path: ".env.local" });
const apply = process.argv.includes("--apply");

async function readRange(range: string): Promise<string[][]> {
  const auth = new google.auth.GoogleAuth({
    credentials: {
      client_email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      private_key: process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n").replace(/^"|"$/g, ""),
    },
    scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
  });
  const res = await google.sheets({ version: "v4", auth }).spreadsheets.values.get({
    spreadsheetId: process.env.GOOGLE_SHEET_ID,
    range,
  });
  return (res.data.values ?? []) as string[][];
}

async function main() {
  const { employees, report } = parseEmployees(await readRange("BIOSTAR!A:F"));
  const { devices, collisions, blank } = parseDevices(await readRange("PERANGKAT!A:B"));
  const lineNames = [...new Set([UNDETERMINED_LINE, ...devices.map((d) => d.lineName)])];

  console.log(`Karyawan : ${employees.length} (baris kosong ${report.blank}, duplikat ${report.duplicates.length}, notasi ilmiah ${report.scientific.length})`);
  console.log(`Device   : ${devices.length} (FR ${devices.filter((d) => d.source === "FR").length}, Biostar ${devices.filter((d) => d.source === "BIOSTAR").length}, baris kosong ${blank}, bentrok kunci ${collisions.length})`);
  console.log(`Line     : ${lineNames.length} -> ${lineNames.map((n) => `${n}[${siteOfLine(n)}]`).join(", ")}`);
  if (report.duplicates.length) console.log("Duplikat NIK:", report.duplicates.join(", "));
  if (report.scientific.length) console.log("NP notasi ilmiah:", report.scientific.join(", "));
  if (collisions.length) console.log("Bentrok kunci device:", collisions.join("; "));

  if (report.scientific.length || collisions.length) {
    throw new Error("Ada data bermasalah (notasi ilmiah atau bentrok kunci). Perbaiki sumber dulu.");
  }
  if (!apply) {
    console.log("\nDry-run. Jalankan dengan --apply untuk menulis ke database.");
    return;
  }

  // Import dinamis supaya DATABASE_URL sudah terbaca dari .env.local.
  const { db, lines, devices: devicesTable, securityEmployees } = await import("../lib/db");
  const { sql } = await import("drizzle-orm");

  await db.transaction(async (tx) => {
    await tx
      .insert(lines)
      .values(lineNames.map((name) => ({ name, site: siteOfLine(name) })))
      .onConflictDoUpdate({ target: lines.name, set: { site: sql`excluded.site` } });
    const lineRows = await tx.select({ id: lines.id, name: lines.name }).from(lines);
    const lineId = new Map(lineRows.map((l) => [l.name, l.id]));

    await tx
      .insert(devicesTable)
      .values(
        devices.map((d) => ({
          source: d.source,
          doorName: d.doorName,
          doorKey: d.doorKey,
          deviceCode: d.deviceCode,
          lineId: lineId.get(d.lineName)!,
        })),
      )
      .onConflictDoUpdate({
        target: [devicesTable.source, devicesTable.doorKey],
        set: {
          doorName: sql`excluded.door_name`,
          deviceCode: sql`excluded.device_code`,
          lineId: sql`excluded.line_id`,
        },
      });

    await tx
      .insert(securityEmployees)
      .values(employees)
      .onConflictDoUpdate({
        target: securityEmployees.nik,
        set: {
          npAsli: sql`excluded.np_asli`,
          nama: sql`excluded.nama`,
          jabatan: sql`excluded.jabatan`,
          kodeUnit: sql`excluded.kode_unit`,
          unitKerja: sql`excluded.unit_kerja`,
          departemen: sql`excluded.departemen`,
        },
      });
  });
  console.log("\nSelesai: data ditulis ke database.");
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
