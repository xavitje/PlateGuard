-- Before an ingredient is deleted, the guest allergies that point at it become typed-in
-- allergies with its name (a manual check), at every location of the organization. Runs as the
-- table owner: the caller's row-level security only shows its own location's guests, and a row
-- it cannot see would otherwise lose its ingredient and break guest_allergy_exactly_one_kind.
CREATE OR REPLACE FUNCTION keep_guest_allergies_of_ingredient(p_ingredient uuid, p_label text, p_key text)
  RETURNS integer
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS
$$
DECLARE
  n integer;
BEGIN
  -- Only an ingredient of the caller's own organization.
  IF NOT EXISTS (SELECT 1 FROM ingredient WHERE id = p_ingredient AND organization_id = app_org_id()) THEN
    RETURN 0;
  END IF;
  -- The guest already has this typed-in allergy: the ingredient row goes.
  DELETE FROM guest_allergy a
  WHERE a.ingredient_id = p_ingredient
    AND EXISTS (SELECT 1 FROM guest_allergy b WHERE b.guest_id = a.guest_id AND b.custom_key = p_key);
  UPDATE guest_allergy
  SET ingredient_id = NULL, custom_label = p_label, custom_key = p_key
  WHERE ingredient_id = p_ingredient;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END
$$;

REVOKE ALL ON FUNCTION keep_guest_allergies_of_ingredient(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION keep_guest_allergies_of_ingredient(uuid, text, text) TO plateguard_app;
