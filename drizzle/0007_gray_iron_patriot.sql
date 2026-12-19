ALTER TABLE "devices" ADD COLUMN "is_mobile" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- Tandai Reader Mobile yang sudah ada sebagai perangkat bergerak (Line dipilih per rekap).
UPDATE "devices" SET "is_mobile" = true WHERE "door_key" = 'READERMOBILE';
