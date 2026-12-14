-- Drinks carry their own allergens (beer: gluten), checked on the label like an ingredient.
ALTER TABLE "dish" ADD COLUMN "contains" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "dish" ADD COLUMN "may_contain" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "dish" ADD COLUMN "allergens_checked_at" TIMESTAMP(3);
