-- Proof of the terms and data processing agreement the owner accepted at sign-up.
ALTER TABLE "organization" ADD COLUMN "terms_version" TEXT;
ALTER TABLE "organization" ADD COLUMN "terms_accepted_at" TIMESTAMP(3);
