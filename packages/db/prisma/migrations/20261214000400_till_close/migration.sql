-- CreateTable
CREATE TABLE "till_close" (
    "id" UUID NOT NULL,
    "location_id" UUID NOT NULL,
    "seq_from" INTEGER NOT NULL,
    "seq_to" INTEGER NOT NULL,
    "counted_cash_cents" INTEGER NOT NULL,
    "report" JSONB NOT NULL,
    "closed_by_id" UUID NOT NULL,
    "closed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "till_close_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "till_close_location_id_seq_from_key" ON "till_close"("location_id", "seq_from");

ALTER TABLE "till_close" ADD CONSTRAINT "till_close_counted_cash_check" CHECK ("counted_cash_cents" >= 0);

-- Tenant isolation, as for the other till tables.
ALTER TABLE "till_close" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "till_close"
  USING (location_id = ANY (app_location_ids()))
  WITH CHECK (location_id = ANY (app_location_ids()));

-- A closed day is never changed.
CREATE TRIGGER till_close_append_only BEFORE UPDATE OR DELETE ON "till_close"
  FOR EACH ROW EXECUTE FUNCTION reject_change();
CREATE TRIGGER till_close_no_truncate BEFORE TRUNCATE ON "till_close"
  FOR EACH STATEMENT EXECUTE FUNCTION reject_change();
