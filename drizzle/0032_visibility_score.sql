CREATE TYPE "public"."run_analysis_status" AS ENUM('queued', 'running', 'done', 'failed');--> statement-breakpoint
CREATE TABLE "run_analysis" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"status" "run_analysis_status" DEFAULT 'queued' NOT NULL,
	"model" text,
	"extractor_version" text,
	"analyzed" integer DEFAULT 0 NOT NULL,
	"failed" integer DEFAULT 0 NOT NULL,
	"cost_usd" numeric DEFAULT '0' NOT NULL,
	"error" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"locked_at" timestamp,
	"lease_token" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "run_analysis_run_id_unique" UNIQUE("run_id")
);
--> statement-breakpoint
CREATE TABLE "visibility_score" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"business_id" uuid NOT NULL,
	"slice" text NOT NULL,
	"score_version" text NOT NULL,
	"cohort_key" text NOT NULL,
	"components" jsonb,
	"score" numeric,
	"usable" integer NOT NULL,
	"planned" integer NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "aeo_result" ADD COLUMN "recommended" boolean;--> statement-breakpoint
ALTER TABLE "aeo_result" ADD COLUMN "rec_stance" text;--> statement-breakpoint
ALTER TABLE "aeo_result" ADD COLUMN "rec_position" integer;--> statement-breakpoint
ALTER TABLE "aeo_result" ADD COLUMN "rec_excerpt" text;--> statement-breakpoint
ALTER TABLE "aeo_result" ADD COLUMN "extractor_version" text;--> statement-breakpoint
ALTER TABLE "run_analysis" ADD CONSTRAINT "run_analysis_run_id_aeo_run_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."aeo_run"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "visibility_score" ADD CONSTRAINT "visibility_score_run_id_aeo_run_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."aeo_run"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "visibility_score" ADD CONSTRAINT "visibility_score_business_id_business_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."business"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "visibility_score_run_slice_uq" ON "visibility_score" USING btree ("run_id","slice","score_version");--> statement-breakpoint
CREATE INDEX "visibility_score_business_idx" ON "visibility_score" USING btree ("business_id","slice","created_at");