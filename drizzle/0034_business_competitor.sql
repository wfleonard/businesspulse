CREATE TYPE "public"."business_competitor_status" AS ENUM('suggested', 'confirmed', 'dismissed');--> statement-breakpoint
CREATE TABLE "business_competitor" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" uuid NOT NULL,
	"host" text NOT NULL,
	"status" "business_competitor_status" DEFAULT 'suggested' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "aeo_result" ADD COLUMN "rec_rivals" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "business_competitor" ADD CONSTRAINT "business_competitor_business_id_business_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."business"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "business_competitor_host_uq" ON "business_competitor" USING btree ("business_id","host");