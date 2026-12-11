-- Allergens the ingredient library expects (gluten in couscous) that whoever verified the label
-- confirmed are not in this product (a gluten-free couscous). Without it, verifying is refused.
ALTER TABLE "ingredient" ADD COLUMN "absent_confirmed" TEXT[] DEFAULT ARRAY[]::TEXT[];
