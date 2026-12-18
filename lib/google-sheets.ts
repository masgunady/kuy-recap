import { google } from "googleapis";
import { normalizeNik } from "./nik-normalizer";
import { doorKey } from "./door-name";

const auth = new google.auth.GoogleAuth({
    credentials: {
      client_email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      private_key: process.env.GOOGLE_PRIVATE_KEY
        ? process.env.GOOGLE_PRIVATE_KEY.replace(/\\n/g, "\n").replace(/^"|"$/g, "")
        : undefined,
    },
    scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"]
  });

const sheets = google.sheets({version: "v4", auth});

export async function getSecurityNiks(sheetname: "MORPHO" | "BIOSTAR"): Promise<string[]> {
  let rows: string[][] | null | undefined;
  try {
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: process.env.GOOGLE_SHEET_ID,
      range: `${sheetname}!A:A`,
    });
    rows = response.data.values;
  } catch (error) {
    console.error(`Gagal mengambil data dari Sheet ${sheetname}:`, error);
    throw new Error(`Gagal membaca daftar personel pengamanan dari Google Sheets (${sheetname}).`);
  }

  return (rows ?? [])
    .map((row) => row[0]?.trim())
    .filter((val) => val && val.toLowerCase() !== "np")
    .map((val) => normalizeNik(val));
}

export async function getDoorMapping(): Promise<Record<string, string>> {
  let rows: string[][] | null | undefined;
  try {
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: process.env.GOOGLE_SHEET_ID,
      range: `PERANGKAT!A:B`,
    });
    rows = response.data.values;
  } catch (error) {
    console.error("Gagal mengambil data mapping perangkat:", error);
    throw new Error("Gagal membaca pemetaan perangkat dari Google Sheets (PERANGKAT).");
  }

  const mapping: Record<string, string> = {};
  (rows ?? []).forEach((row, index) => {
    if (index === 0 && row[0]?.toLowerCase() === "door") return;
    const doorName = row[0]?.trim();
    const lineName = row[1]?.trim();
    if (doorName && lineName) {
      mapping[doorKey(doorName)] = lineName;
    }
  });
  return mapping;
}
