import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  jsonb,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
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
    // Perangkat bergerak (mis. Reader Mobile): lokasinya berpindah, jadi Line-nya dipilih per rekap, bukan di master.
    isMobile: boolean("is_mobile").notNull().default(false),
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
    // Nomor Pegawai untuk login alternatif. Disimpan huruf besar; null = akun hanya login dengan email.
    np: text("np"),
    passwordHash: text("password_hash").notNull(),
    name: text("name").notNull(),
    role: userRoleEnum("role").notNull().default("operator"),
    isActive: boolean("is_active").notNull().default(true),
    // Diisi saat password diganti lewat reset. Sesi JWT yang diterbitkan sebelum waktu ini ditolak.
    passwordChangedAt: timestamp("password_changed_at", { withTimezone: true }),
    // Admin yang membuat akun (Fase 6b). Null untuk akun hasil seed atau bila pembuatnya dihapus.
    createdBy: uuid("created_by").references((): AnyPgColumn => users.id, { onDelete: "set null" }),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [uniqueIndex("users_email_uq").on(t.email), uniqueIndex("users_np_uq").on(t.np)],
);

// Token reset password (Fase 6). Hanya hash SHA-256 yang disimpan, token mentah hanya ada di email.
export const passwordResetTokens = pgTable(
  "password_reset_tokens",
  {
    id: id(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("password_reset_tokens_hash_uq").on(t.tokenHash),
    index("password_reset_tokens_user_idx").on(t.userId),
  ],
);

// Penghitung percobaan login gagal untuk rate limit. Disimpan di Postgres karena counter in-memory
// tidak dibagi antar instance serverless. Kunci: `email:<email>` atau `ip:<ip>`.
export const loginAttempts = pgTable("login_attempts", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull().defaultNow(),
});

// ---- History rekap (Fase 5) ----
// Snapshot agregat: tanpa NIK dan nama. Nama Line dan door disalin sebagai teks (tanpa FK ke lines/devices)
// supaya angka tidak ikut berubah saat master diubah. CSV mentah tidak disimpan, hanya hash-nya.
export const recaps = pgTable(
  "recaps",
  {
    id: id(),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    dataDateFrom: date("data_date_from", { mode: "string" }).notNull(),
    dataDateTo: date("data_date_to", { mode: "string" }).notNull(),
    startTime: text("start_time").notNull(), // HH:MM
    endTime: text("end_time").notNull(),
    note: text("note"),
    fileHash: text("file_hash").notNull(), // sha256(sha256(FR) + sha256(Biostar))
    totalHadir: integer("total_hadir").notNull(),
    hadirJakarta: integer("hadir_jakarta").notNull(),
    hadirKarawang: integer("hadir_karawang").notNull(),
    hadirBelumDitentukan: integer("hadir_belum_ditentukan").notNull(),
    totalSecurity: integer("total_security").notNull(),
    securityJakarta: integer("security_jakarta").notNull(),
    securityKarawang: integer("security_karawang").notNull(),
    securityBelumDitentukan: integer("security_belum_ditentukan").notNull(),
    multiLineCount: integer("multi_line_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("recaps_file_hash_idx").on(t.fileHash),
    index("recaps_data_date_idx").on(t.dataDateFrom),
    index("recaps_created_by_idx").on(t.createdBy),
  ],
);

export const recapLineStats = pgTable(
  "recap_line_stats",
  {
    id: id(),
    recapId: uuid("recap_id")
      .notNull()
      .references(() => recaps.id, { onDelete: "cascade" }),
    position: integer("position").notNull(), // urutan asli dari hasil rekap
    lineName: text("line_name").notNull(),
    total: integer("total").notNull(),
  },
  (t) => [index("recap_line_stats_recap_idx").on(t.recapId)],
);

export const recapUnclassified = pgTable(
  "recap_unclassified",
  {
    id: id(),
    recapId: uuid("recap_id")
      .notNull()
      .references(() => recaps.id, { onDelete: "cascade" }),
    source: deviceSourceEnum("source").notNull(),
    doorName: text("door_name").notNull(),
    taps: integer("taps").notNull(),
    people: integer("people").notNull(),
  },
  (t) => [index("recap_unclassified_recap_idx").on(t.recapId)],
);

// Jejak aksi. entity_id tanpa FK supaya log bertahan setelah rekap dihapus. `meta` tanpa data pribadi.
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: id(),
    userId: uuid("user_id"),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: uuid("entity_id"),
    meta: jsonb("meta").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_logs_created_at_idx").on(t.createdAt)],
);
