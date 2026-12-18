// Validasi input karyawan pengamanan (murni, tanpa I/O). Dipakai server action dan impor massal.
import { z } from "zod";
import { normalizeNik } from "../nik-normalizer";

export type Parsed<T> = { ok: true; data: T } | { ok: false; error: string };

const blankToNull = (s: string | null | undefined) => {
  const v = (s ?? "").trim().replace(/\s+/g, " ");
  return v === "" ? null : v;
};

// Notasi ilmiah hasil ekspor Excel, misalnya 2.60000392E8: nilainya sudah rusak, jangan ditebak.
const SCIENTIFIC = /^\d+(\.\d+)?E[+-]?\d+$/i;

export type NpCheck =
  | { ok: true; nik: string; npAsli: string }
  | { ok: false; reason: "empty" | "scientific" | "unknown_format"; value: string };

export const NP_REASON_LABEL: Record<Extract<NpCheck, { ok: false }>["reason"], string> = {
  empty: "NP kosong",
  scientific: "NP bernotasi ilmiah (rusak karena ekspor Excel)",
  unknown_format: "Format NP tidak dikenal (bukan angka dan prefix huruf tidak dikenal)",
};

// NIK selalu ternormalisasi lewat normalizeNik dan harus berupa angka saja.
export function checkNp(raw: string | null | undefined): NpCheck {
  const np = (raw ?? "").trim();
  if (!np) return { ok: false, reason: "empty", value: np };
  if (SCIENTIFIC.test(np)) return { ok: false, reason: "scientific", value: np };
  const nik = normalizeNik(np);
  if (!/^\d+$/.test(nik)) return { ok: false, reason: "unknown_format", value: np };
  return { ok: true, nik, npAsli: np };
}

const optionalText = (max: number, label: string) =>
  z
    .string()
    .nullish()
    .transform(blankToNull)
    .pipe(z.string().max(max, `${label} maksimal ${max} karakter.`).nullable());

export const employeeFieldsSchema = z.object({
  nama: optionalText(120, "Nama"),
  jabatan: optionalText(120, "Jabatan"),
  kodeUnit: optionalText(40, "Kode unit"),
  unitKerja: optionalText(120, "Unit kerja"),
  departemen: optionalText(120, "Departemen"),
});

export const employeeInputSchema = employeeFieldsSchema.extend({
  np: z.string({ message: "NP wajib diisi." }).max(30, "NP maksimal 30 karakter."),
});

export type EmployeeInput = z.infer<typeof employeeFieldsSchema> & { nik: string; npAsli: string };

function firstError(e: z.ZodError): string {
  return e.issues[0]?.message ?? "Input tidak valid.";
}

export function parseEmployeeInput(raw: unknown): Parsed<EmployeeInput> {
  const r = employeeInputSchema.safeParse(raw);
  if (!r.success) return { ok: false, error: firstError(r.error) };
  const np = checkNp(r.data.np);
  if (!np.ok) return { ok: false, error: `${NP_REASON_LABEL[np.reason]}.` };
  const { np: _np, ...fields } = r.data;
  void _np;
  return { ok: true, data: { ...fields, nik: np.nik, npAsli: np.npAsli } };
}
