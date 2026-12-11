-- A deleted dish stays as a row: orders, visits and incidents still point at it by id.
ALTER TABLE "dish" ADD COLUMN "deleted_at" TIMESTAMP(3);

-- A stopped restaurant: closed at once, its personal data wiped after the keep period.
ALTER TABLE "organization" ADD COLUMN "closed_at" TIMESTAMP(3);
ALTER TABLE "organization" ADD COLUMN "purged_at" TIMESTAMP(3);
