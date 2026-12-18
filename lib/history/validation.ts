// Validasi input simpan history (murni, tanpa I/O).
import { z } from "zod";

export type Parsed<T> = { ok: true; data: T } | { ok: false; error: string };

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function validDate(s: string): boolean {
  if (!DATE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s && s >= "2000-01-01" && s <= "2100-12-31";
}

const time = (label: string) => z.string().regex(TIME, `${label} harus berformat JJ:MM.`);
const date = (label: string) => z.string().refine(validDate, `${label} tidak valid.`);

const schema = z
  .object({
    startTime: time("Jam mulai"),
    endTime: time("Jam akhir"),
    dataDateFrom: date("Tanggal data (dari)"),
    dataDateTo: date("Tanggal data (sampai)"),
    note: z
      .string()
      .nullish()
      .transform((s) => {
        const v = (s ?? "").trim().replace(/\s+/g, " ");
        return v === "" ? null : v;
      })
      .pipe(z.string().max(200, "Catatan maksimal 200 karakter.").nullable()),
    force: z.boolean().default(false),
  })
  .refine((v) => v.dataDateFrom <= v.dataDateTo, {
    message: "Tanggal data (dari) tidak boleh setelah tanggal sampai.",
  });

export type SaveInput = z.infer<typeof schema>;

export function parseSaveInput(raw: unknown): Parsed<SaveInput> {
  const r = schema.safeParse(raw);
  if (r.success) return { ok: true, data: r.data };
  return { ok: false, error: r.error.issues[0]?.message ?? "Input tidak valid." };
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s: unknown): s is string => typeof s === "string" && UUID_RE.test(s);
