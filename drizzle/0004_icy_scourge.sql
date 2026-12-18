CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"action" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" uuid,
	"meta" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recap_line_stats" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recap_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"line_name" text NOT NULL,
	"total" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recap_unclassified" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recap_id" uuid NOT NULL,
	"source" "device_source" NOT NULL,
	"door_name" text NOT NULL,
	"taps" integer NOT NULL,
	"people" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recaps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_by" uuid,
	"data_date_from" date NOT NULL,
	"data_date_to" date NOT NULL,
	"start_time" text NOT NULL,
	"end_time" text NOT NULL,
	"note" text,
	"file_hash" text NOT NULL,
	"total_hadir" integer NOT NULL,
	"hadir_jakarta" integer NOT NULL,
	"hadir_karawang" integer NOT NULL,
	"hadir_belum_ditentukan" integer NOT NULL,
	"total_security" integer NOT NULL,
	"security_jakarta" integer NOT NULL,
	"security_karawang" integer NOT NULL,
	"security_belum_ditentukan" integer NOT NULL,
	"multi_line_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "recap_line_stats" ADD CONSTRAINT "recap_line_stats_recap_id_recaps_id_fk" FOREIGN KEY ("recap_id") REFERENCES "public"."recaps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recap_unclassified" ADD CONSTRAINT "recap_unclassified_recap_id_recaps_id_fk" FOREIGN KEY ("recap_id") REFERENCES "public"."recaps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recaps" ADD CONSTRAINT "recaps_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "recap_line_stats_recap_idx" ON "recap_line_stats" USING btree ("recap_id");--> statement-breakpoint
CREATE INDEX "recap_unclassified_recap_idx" ON "recap_unclassified" USING btree ("recap_id");--> statement-breakpoint
CREATE INDEX "recaps_file_hash_idx" ON "recaps" USING btree ("file_hash");--> statement-breakpoint
CREATE INDEX "recaps_data_date_idx" ON "recaps" USING btree ("data_date_from");--> statement-breakpoint
CREATE INDEX "recaps_created_by_idx" ON "recaps" USING btree ("created_by");