ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "adhesion_cc_emails" text[] DEFAULT '{}' NOT NULL;
