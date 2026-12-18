-- Primary key integer -> UUID. Postgres tidak bisa mengubah integer ke uuid lewat ALTER, jadi tabel
-- dibuat ulang. Aman karena isinya hanya data seed dari scripts/migrate-from-sheets.ts (jalankan ulang).
DROP TABLE "devices";--> statement-breakpoint
DROP TABLE "lines";--> statement-breakpoint
DROP TABLE "security_employees";--> statement-breakpoint
CREATE TABLE "lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"site" "site" DEFAULT 'BELUM_DITENTUKAN' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "devices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source" "device_source" NOT NULL,
	"door_name" text NOT NULL,
	"door_key" text NOT NULL,
	"device_code" text,
	"device_id" text,
	"ip" text,
	"line_id" uuid NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "security_employees" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nik" text NOT NULL,
	"np_asli" text NOT NULL,
	"nama" text,
	"jabatan" text,
	"kode_unit" text,
	"unit_kerja" text,
	"departemen" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "devices" ADD CONSTRAINT "devices_line_id_lines_id_fk" FOREIGN KEY ("line_id") REFERENCES "public"."lines"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "lines_name_uq" ON "lines" USING btree ("name");--> statement-breakpoint
CREATE UNIQUE INDEX "devices_source_door_key_uq" ON "devices" USING btree ("source","door_key");--> statement-breakpoint
CREATE INDEX "devices_line_id_idx" ON "devices" USING btree ("line_id");--> statement-breakpoint
CREATE UNIQUE INDEX "security_employees_nik_uq" ON "security_employees" USING btree ("nik");
