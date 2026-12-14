CREATE TYPE "public"."monitor_cadence" AS ENUM('weekly', 'monthly');--> statement-breakpoint
CREATE TYPE "public"."monitor_plan" AS ENUM('monitor', 'professional');--> statement-breakpoint
ALTER TYPE "public"."aeo_run_tier" ADD VALUE 'monitor';--> statement-breakpoint
CREATE TABLE "monitor_schedule" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" uuid NOT NULL,
	"plan" "monitor_plan" DEFAULT 'professional' NOT NULL,
	"cadence" "monitor_cadence" DEFAULT 'weekly' NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"timezone" text DEFAULT 'America/New_York' NOT NULL,
	"weekday" integer DEFAULT 1 NOT NULL,
	"month_day" integer DEFAULT 1 NOT NULL,
	"local_time" text DEFAULT '06:00' NOT NULL,
	"next_due_at" timestamp,
	"monthly_cap_usd" numeric DEFAULT '30' NOT NULL,
	"last_slot_at" timestamp,
	"last_note" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "monitor_schedule_business_id_unique" UNIQUE("business_id")
);
--> statement-breakpoint
ALTER TABLE "aeo_run" ADD COLUMN "schedule_id" uuid;--> statement-breakpoint
ALTER TABLE "aeo_run" ADD COLUMN "slot_at" timestamp;--> statement-breakpoint
ALTER TABLE "aeo_run" ADD COLUMN "question_filter" jsonb;--> statement-breakpoint
ALTER TABLE "monitor_schedule" ADD CONSTRAINT "monitor_schedule_business_id_business_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."business"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "monitor_schedule_due_idx" ON "monitor_schedule" USING btree ("enabled","next_due_at");--> statement-breakpoint
ALTER TABLE "aeo_run" ADD CONSTRAINT "aeo_run_schedule_id_monitor_schedule_id_fk" FOREIGN KEY ("schedule_id") REFERENCES "public"."monitor_schedule"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "aeo_run_schedule_slot_uq" ON "aeo_run" USING btree ("schedule_id","slot_at");