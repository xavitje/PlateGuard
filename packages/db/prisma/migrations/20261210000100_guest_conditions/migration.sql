-- Guest conditions: what a guest has (coeliac disease, a lactose intolerance), as opposed to what a
-- recipe contains (gluten, milk). A condition points at the allergen it stands for (parent_code)
-- and is never used to label ingredients. Codes match CONDITIONS in @plateguard/domain.
ALTER TABLE "allergen" ADD COLUMN "is_condition" BOOLEAN NOT NULL DEFAULT false;

-- Only where the EU tree is already there: a fresh database gets all of this from the seed.
INSERT INTO "allergen" ("code", "parent_code", "organization_id", "is_eu14", "is_condition")
SELECT c.code, c.parent, NULL, false, true
FROM (VALUES
  ('COELIAC', 'GLUTEN'),
  ('GLUTEN_SENSITIVITY', 'GLUTEN'),
  ('COW_MILK_ALLERGY', 'MILK'),
  ('LACTOSE_INTOLERANCE', 'MILK')
) AS c(code, parent)
WHERE EXISTS (SELECT 1 FROM "allergen" a WHERE a."code" = c.parent)
ON CONFLICT ("code") DO UPDATE SET "parent_code" = EXCLUDED."parent_code", "is_condition" = true;

INSERT INTO "allergen_translation" ("allergen_code", "locale", "organization_id", "name")
SELECT t.code, t.locale, NULL, t.name
FROM (VALUES
  ('COELIAC', 'en', 'Coeliac disease'),
  ('COELIAC', 'nl', 'Coeliakie'),
  ('GLUTEN_SENSITIVITY', 'en', 'Gluten sensitivity (non-coeliac)'),
  ('GLUTEN_SENSITIVITY', 'nl', 'Glutensensitiviteit (geen coeliakie)'),
  ('COW_MILK_ALLERGY', 'en', 'Cow''s milk allergy'),
  ('COW_MILK_ALLERGY', 'nl', 'Koemelkallergie'),
  ('LACTOSE_INTOLERANCE', 'en', 'Lactose intolerance'),
  ('LACTOSE_INTOLERANCE', 'nl', 'Lactose-intolerantie')
) AS t(code, locale, name)
WHERE EXISTS (SELECT 1 FROM "allergen" a WHERE a."code" = t.code)
ON CONFLICT ("allergen_code", "locale") DO UPDATE SET "name" = EXCLUDED."name";

-- EU 1169/2011 Annex II names "wheat (such as spelt and khorasan wheat)": a wheat allergy reacts to both.
UPDATE "allergen" SET "parent_code" = 'GLUTEN_WHEAT'
  WHERE "code" IN ('GLUTEN_SPELT', 'GLUTEN_KAMUT')
    AND EXISTS (SELECT 1 FROM "allergen" w WHERE w."code" = 'GLUTEN_WHEAT');

-- What the waiters of this location see: which allergies are quick picks, and the restaurant's own
-- additions to the list. NULL until the owner changes it: the app then shows its defaults.
ALTER TABLE "location" ADD COLUMN "allergy_options" JSONB;
