ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "is_base_plan" boolean DEFAULT false NOT NULL;
