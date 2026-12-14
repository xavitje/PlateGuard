-- Alternatives per ingredient (gluten-free couscous for couscous).
CREATE TABLE "ingredient_substitution" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "ingredient_id" UUID NOT NULL,
    "replacement_id" UUID NOT NULL,
    "suitable_for_severe" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "ingredient_substitution_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ingredient_substitution_ingredient_id_replacement_id_key"
  ON "ingredient_substitution"("ingredient_id", "replacement_id");

ALTER TABLE "ingredient_substitution" ADD CONSTRAINT "ingredient_substitution_ingredient_id_fkey"
  FOREIGN KEY ("ingredient_id") REFERENCES "ingredient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ingredient_substitution" ADD CONSTRAINT "ingredient_substitution_replacement_id_fkey"
  FOREIGN KEY ("replacement_id") REFERENCES "ingredient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Tenant isolation, as for substitution.
ALTER TABLE "ingredient_substitution" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "ingredient_substitution"
  USING (organization_id = app_org_id()) WITH CHECK (organization_id = app_org_id());

-- A dish can turn an ingredient's alternative off.
ALTER TABLE "dish" ADD COLUMN "swaps_off" UUID[] NOT NULL DEFAULT '{}';

-- An ingredient swapped inside a component, on the ticket.
ALTER TABLE "plate_modification" ADD COLUMN "ingredient_id" UUID;
