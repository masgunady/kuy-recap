// Validasi input manajemen user (murni, tanpa I/O).
import { z } from "zod";

export type Parsed<T> = { ok: true; data: T } | { ok: false; error: string };

export const ROLES = ["admin", "operator"] as const;
export type UserRole = (typeof ROLES)[number];

const email = z
  .string("Email wajib diisi.")
  .trim()
  .toLowerCase()
  .min(1, "Email wajib diisi.")
  .max(254, "Email terlalu panjang.")
  .pipe(z.email("Format email tidak valid."));

// NP: huruf/angka (boleh titik, garis bawah, strip), disimpan huruf besar. Kosong = null.
export const NP_PATTERN = /^[A-Z0-9][A-Z0-9._-]{0,29}$/;
export const np = z
  .string("NP tidak valid.")
  .nullish()
  .transform((s) => (s ?? "").trim().toUpperCase())
  .pipe(
    z
      .string()
      .refine((s) => s === "" || NP_PATTERN.test(s), "NP hanya boleh huruf, angka, titik, garis bawah, atau strip (maks 30 karakter)."),
  )
  .transform((s) => (s === "" ? null : s));

const name = z
  .string("Nama wajib diisi.")
  .transform((s) => s.trim().replace(/\s+/g, " "))
  .pipe(z.string().min(1, "Nama wajib diisi.").max(120, "Nama maksimal 120 karakter."));

const role = z.enum(ROLES, "Role harus admin atau operator.");
const userId = z.uuid("ID user tidak valid.");

const createSchema = z.object({ email, np, name, role });

function run<S extends z.ZodType>(schema: S, raw: unknown): Parsed<z.output<S>> {
  const r = schema.safeParse(raw);
  return r.success ? { ok: true, data: r.data } : { ok: false, error: r.error.issues[0].message };
}

export type CreateUserInput = z.output<typeof createSchema>;
export const parseCreateUserInput = (raw: unknown) => run(createSchema, raw);
export const parseNp = (raw: unknown) => run(np, raw);
export const parseUserId = (raw: unknown) => run(userId, raw);
export const parseRole = (raw: unknown) => run(role, raw);
export const parseActiveFlag = (raw: unknown) => run(z.boolean("Status tidak valid."), raw);
