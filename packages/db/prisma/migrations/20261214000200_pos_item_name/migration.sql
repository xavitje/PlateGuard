-- The item's name in the till, for tills whose item list PlateGuard cannot fetch (MplusKASSA
-- without a partner account): learned from orders or an imported article list.
ALTER TABLE pos_item_mapping ADD COLUMN external_name TEXT;
