// Validasi opsi rekap dari form (murni, tanpa I/O): rentang jam, rentang tanggal (shift malam), Line Reader Mobile.
export type RecapOptions = {
  startTime: string;
  endTime: string;
  startDate?: string; // YYYY-MM-DD, selalu berpasangan dengan endDate
  endDate?: string;
  mobileLine?: string;
};
export type OptionsResult = { ok: true; data: RecapOptions } | { ok: false; error: string };

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function validDate(s: string): boolean {
  if (!DATE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s && s >= "2000-01-01" && s <= "2100-12-31";
}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export function parseRecapOptions(raw: {
  startTime?: unknown;
  endTime?: unknown;
  startDate?: unknown;
  endDate?: unknown;
  mobileLine?: unknown;
}): OptionsResult {
  const startTime = str(raw.startTime) || "00:00";
  const endTime = str(raw.endTime) || "23:59";
  if (!TIME.test(startTime)) return { ok: false, error: "Jam mulai harus berformat JJ:MM." };
  if (!TIME.test(endTime)) return { ok: false, error: "Jam akhir harus berformat JJ:MM." };

  const startDate = str(raw.startDate);
  const endDate = str(raw.endDate);
  const mobileLine = str(raw.mobileLine);
  if (mobileLine.length > 60) return { ok: false, error: "Nama Line tidak valid." };
  const out: RecapOptions = { startTime, endTime, ...(mobileLine ? { mobileLine } : {}) };

  if (!startDate && !endDate) return { ok: true, data: out };
  if (!startDate || !endDate)
    return { ok: false, error: "Isi tanggal mulai dan tanggal akhir sekaligus, atau kosongkan keduanya." };
  if (!validDate(startDate)) return { ok: false, error: "Tanggal mulai tidak valid." };
  if (!validDate(endDate)) return { ok: false, error: "Tanggal akhir tidak valid." };
  if (`${startDate}${startTime}` > `${endDate}${endTime}`)
    return { ok: false, error: "Waktu mulai tidak boleh setelah waktu akhir." };
  return { ok: true, data: { ...out, startDate, endDate } };
}
