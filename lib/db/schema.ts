import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { v7 as uuidv7 } from "uuid";

export const siteEnum = pgEnum("site", ["JAKARTA", "KARAWANG", "BELUM_DITENTUKAN"]);
export const deviceSourceEnum = pgEnum("device_source", ["FR", "BIOSTAR"]);
export const userRoleEnum = pgEnum("user_role", ["admin", "operator"]);

// Primary key UUIDv7 (berurutan menurut waktu, jadi index tetap rapat). Dibuat di aplikasi karena
// Postgres 17 belum punya uuidv7(); default gen_random_uuid() hanya jaring pengaman untuk insert manual.
export const id = () =>
  uuid("id")
    .primaryKey()
    .$defaultFn(() => uuidv7())
    .default(sql`gen_random_uuid()`);

export const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

// Line (area operasional). Site adalah kolom eksplisit, bukan deteksi substring "JAKARTA".
export const lines = pgTable(
  "lines",
  {
    id: id(),
    name: text("name").notNull(),
    site: siteEnum("site").notNull().default("BELUM_DITENTUKAN"),
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps,
  },
  (t) => [uniqueIndex("lines_name_uq").on(t.name)],
);

// Perangkat absensi. Kunci unik: (source, door_key).
// FR: door_key dari kode `Fnnn`. Biostar: door_key dari nama lokasi tanpa awalan `[nn]`, dinormalisasi lewat doorKey().
export const devices = pgTable(
  "devices",
  {
    id: id(),
    source: deviceSourceEnum("source").notNull(),
    doorName: text("door_name").notNull(),
    doorKey: text("door_key").notNull(),
    deviceCode: text("device_code"), // `Fnnn` (FR) atau nomor Biostar
    deviceId: text("device_id"),
    ip: text("ip"),
    lineId: uuid("line_id")
      .notNull()
      .references(() => lines.id, { onDelete: "restrict" }),
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("devices_source_door_key_uq").on(t.source, t.doorKey),
    index("devices_line_id_idx").on(t.lineId),
  ],
);

// Personel pengamanan. Dinonaktifkan, tidak dihapus.
export const securityEmployees = pgTable(
  "security_employees",
  {
    id: id(),
    nik: text("nik").notNull(), // sudah lewat normalizeNik()
    npAsli: text("np_asli").notNull(),
    nama: text("nama"),
    jabatan: text("jabatan"),
    kodeUnit: text("kode_unit"),
    unitKerja: text("unit_kerja"),
    departemen: text("departemen"),
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps,
  },
  (t) => [uniqueIndex("security_employees_nik_uq").on(t.nik)],
);

// Akun aplikasi. Tidak ada sign-up publik: akun dibuat lewat skrip seed (Fase 2) atau admin (nanti).
// Email disimpan huruf kecil. Dinonaktifkan lewat is_active, tidak dihapus.
export const users = pgTable(
  "users",
  {
    id: id(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    name: text("name").notNull(),
    role: userRoleEnum("role").notNull().default("operator"),
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps,
  },
  (t) => [uniqueIndex("users_email_uq").on(t.email)],
);

// Penghitung percobaan login gagal untuk rate limit. Disimpan di Postgres karena counter in-memory
// tidak dibagi antar instance serverless. Kunci: `email:<email>` atau `ip:<ip>`.
export const loginAttempts = pgTable("login_attempts", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull().defaultNow(),
});
