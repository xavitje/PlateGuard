-- CreateTable
CREATE TABLE "bar_pour" (
    "bill_line_id" UUID NOT NULL,
    "location_id" UUID NOT NULL,
    "poured_by_id" UUID NOT NULL,
    "poured_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bar_pour_pkey" PRIMARY KEY ("bill_line_id")
);

ALTER TABLE "bar_pour" ADD CONSTRAINT "bar_pour_bill_line_id_fkey"
  FOREIGN KEY ("bill_line_id") REFERENCES "bill_line"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Tenant isolation, as for the other till tables.
ALTER TABLE "bar_pour" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "bar_pour"
  USING (location_id = ANY (app_location_ids()))
  WITH CHECK (location_id = ANY (app_location_ids()));

CREATE TRIGGER bar_pour_append_only BEFORE UPDATE OR DELETE ON "bar_pour"
  FOR EACH ROW EXECUTE FUNCTION reject_change();
CREATE TRIGGER bar_pour_no_truncate BEFORE TRUNCATE ON "bar_pour"
  FOR EACH STATEMENT EXECUTE FUNCTION reject_change();
