// Validasi input CRUD device dan line (murni, tanpa I/O). Dipakai di server action.
import { z } from "zod";
import { lookupKey } from "../door-name";

export const SITES = ["JAKARTA", "KARAWANG", "BELUM_DITENTUKAN"] as const;
export const SOURCES = ["FR", "BIOSTAR"] as const;

const collapse = (s: string) => s.trim().replace(/\s+/g, " ");
const blankToNull = (s: string | null | undefined) => {
  const v = (s ?? "").trim();
  return v === "" ? null : v;
};

export const lineInputSchema = z.object({
  name: z
    .string()
    .transform(collapse)
    .pipe(z.string().min(1, "Nama Line wajib diisi.").max(60, "Nama Line maksimal 60 karakter.")),
  site: z.enum(SITES, { message: "Site tidak valid." }),
});

const optionalText = (max: number, label: string) =>
  z
    .string()
    .nullish()
    .transform(blankToNull)
    .pipe(z.string().max(max, `${label} maksimal ${max} karakter.`).nullable());

export const deviceInputSchema = z.object({
  source: z.enum(SOURCES, { message: "Sumber harus FR atau BIOSTAR." }),
  doorName: z
    .string()
    .transform(collapse)
    .pipe(z.string().min(1, "Nama door wajib diisi.").max(200, "Nama door maksimal 200 karakter.")),
  deviceCode: optionalText(20, "Kode device"),
  deviceId: optionalText(40, "Device ID"),
  ip: z
    .string()
    .nullish()
    .transform(blankToNull)
    .pipe(
      z
        .string()
        .regex(/^(\d{1,3}\.){3}\d{1,3}$/, "IP harus berformat IPv4, contoh 10.0.0.5.")
        .refine((v) => v.split(".").every((o) => Number(o) <= 255), "Oktet IP maksimal 255.")
        .nullable(),
    ),
  lineId: z.string().uuid("Line wajib dipilih."),
  isMobile: z.boolean().default(false),
});

export type LineInput = z.infer<typeof lineInputSchema>;
export type DeviceInput = z.infer<typeof deviceInputSchema> & { doorKey: string };

export type Parsed<T> = { ok: true; data: T } | { ok: false; error: string };

function firstError(e: z.ZodError): string {
  return e.issues[0]?.message ?? "Input tidak valid.";
}

export function parseLineInput(raw: unknown): Parsed<LineInput> {
  const r = lineInputSchema.safeParse(raw);
  return r.success ? { ok: true, data: r.data } : { ok: false, error: firstError(r.error) };
}

// FR: kode Fnnn dari nama door. Biostar: nomor [nn] di depan nama.
export function deviceCodeFromName(source: "FR" | "BIOSTAR", doorName: string): string | null {
  if (source === "FR") return doorName.match(/\((F\d{3})\)\s*$/i)?.[1].toUpperCase() ?? null;
  return doorName.match(/^\[(\d+)\]/)?.[1] ?? null;
}

// Kunci device dihitung di server dari nama door (aturan sama dengan migrasi dan pencocokan rekap).
export function parseDeviceInput(raw: unknown): Parsed<DeviceInput> {
  const r = deviceInputSchema.safeParse(raw);
  if (!r.success) return { ok: false, error: firstError(r.error) };
  const key = lookupKey(r.data.source, r.data.doorName);
  if (!key) return { ok: false, error: "Nama door tidak menghasilkan kunci yang valid." };
  return {
    ok: true,
    data: {
      ...r.data,
      deviceCode: r.data.deviceCode ?? deviceCodeFromName(r.data.source, r.data.doorName),
      doorKey: key,
    },
  };
}
