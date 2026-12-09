-- Guest data is anonymized 24 hours after the visit, as the privacy statement promises, unless
-- an incident froze the visit (visit.anonymize_frozen). What stays: the table, the seat, the
-- dishes, the outcome, the times and who did what. What goes: the guest's allergies and every
-- free text a waiter or manager typed about the guest, also in the append-only audit trail.

ALTER TABLE "visit" ADD COLUMN "anonymized_at" TIMESTAMP(3);
CREATE INDEX "visit_anonymized_at_idx" ON "visit"("anonymized_at");
-- The timeline of a seat or plate is read by entity id.
CREATE INDEX "audit_event_entity_id_idx" ON "audit_event"("entity_id");

-- The audit trail and assessments stay append-only, with one exception: inside
-- anonymize_guest_data() (app.anonymizing = on) the data columns may be emptied, nothing else.
CREATE OR REPLACE FUNCTION reject_change_unless_anonymizing() RETURNS trigger
  LANGUAGE plpgsql AS
$$
BEGIN
  IF TG_OP = 'UPDATE' AND current_setting('app.anonymizing', true) = 'on'
     AND (to_jsonb(NEW) - 'payload' - 'input' - 'reasons')
       = (to_jsonb(OLD) - 'payload' - 'input' - 'reasons') THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION '% is append-only: % is not allowed', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'insufficient_privilege';
END
$$;

DROP TRIGGER audit_event_append_only ON audit_event;
CREATE TRIGGER audit_event_append_only
  BEFORE UPDATE OR DELETE ON audit_event
  FOR EACH ROW EXECUTE FUNCTION reject_change_unless_anonymizing();
DROP TRIGGER assessment_append_only ON assessment;
CREATE TRIGGER assessment_append_only
  BEFORE UPDATE OR DELETE ON assessment
  FOR EACH ROW EXECUTE FUNCTION reject_change_unless_anonymizing();

-- Runs as the table owner, for every tenant: called daily by the cron route and before the
-- visit history is read. Returns the number of visits anonymized.
CREATE OR REPLACE FUNCTION anonymize_guest_data() RETURNS integer
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS
$$
DECLARE
  v uuid[];
  g text[];
  p text[];
BEGIN
  SELECT coalesce(array_agg(id), '{}') INTO v FROM (
    SELECT id FROM visit
    WHERE anonymized_at IS NULL AND NOT anonymize_frozen
      AND coalesce(closed_at, opened_at) < (now() AT TIME ZONE 'UTC') - interval '24 hours'
    FOR UPDATE SKIP LOCKED
  ) due;
  IF cardinality(v) = 0 THEN RETURN 0; END IF;
  SELECT coalesce(array_agg(id::text), '{}') INTO g FROM guest WHERE visit_id = ANY (v);
  SELECT coalesce(array_agg(id::text), '{}') INTO p FROM plate_order WHERE visit_id = ANY (v);

  DELETE FROM guest_allergy WHERE guest_id::text = ANY (g);
  UPDATE plate_order SET waiter_note = NULL WHERE id::text = ANY (p) AND waiter_note IS NOT NULL;
  UPDATE plate_modification SET reason_allergens = '{}' WHERE plate_id::text = ANY (p);
  UPDATE override SET reason = '' WHERE plate_id::text = ANY (p);

  PERFORM set_config('app.anonymizing', 'on', true);
  -- The engine input keeps the dish as judged then; the guest's allergies and reasons go.
  UPDATE assessment SET input = input - 'guest', reasons = '[]'
    WHERE plate_id::text = ANY (p);
  UPDATE audit_event SET payload = '{}'
    WHERE entity = 'guest' AND entity_id = ANY (g) AND payload <> '{}';
  UPDATE audit_event SET payload = payload - 'note' - 'reason' - 'waiterNote'
    WHERE entity = 'plate' AND entity_id = ANY (p) AND type IN ('order.created', 'plate.overridden');
  PERFORM set_config('app.anonymizing', 'off', true);

  UPDATE visit SET anonymized_at = now() AT TIME ZONE 'UTC' WHERE id = ANY (v);
  RETURN cardinality(v);
END
$$;

REVOKE ALL ON FUNCTION anonymize_guest_data() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION anonymize_guest_data() TO plateguard_app;
