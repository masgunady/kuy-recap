ALTER TABLE "users" ADD COLUMN "np" text;--> statement-breakpoint
CREATE UNIQUE INDEX "users_np_uq" ON "users" USING btree ("np");