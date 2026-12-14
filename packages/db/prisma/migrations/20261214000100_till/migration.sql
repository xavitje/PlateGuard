-- The till: bills, their lines and payments, and the journal. Kept apart from allergies (see schema).

-- CreateEnum
CREATE TYPE "BillStatus" AS ENUM ('OPEN', 'PAID');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'CARD');

-- AlterTable
ALTER TABLE "dish" ADD COLUMN     "vat_rate" INTEGER NOT NULL DEFAULT 9;

-- CreateTable
CREATE TABLE "bill" (
    "id" UUID NOT NULL,
    "location_id" UUID NOT NULL,
    "visit_id" UUID,
    "label" TEXT NOT NULL,
    "status" "BillStatus" NOT NULL DEFAULT 'OPEN',
    "number" INTEGER,
    "opened_by_id" UUID NOT NULL,
    "opened_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_at" TIMESTAMP(3),

    CONSTRAINT "bill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bill_line" (
    "id" UUID NOT NULL,
    "bill_id" UUID NOT NULL,
    "location_id" UUID NOT NULL,
    "dish_id" UUID,
    "name" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_cents" INTEGER NOT NULL,
    "vat_rate" INTEGER NOT NULL,
    "seat" INTEGER,
    "corrects_id" UUID,
    "reason" TEXT,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bill_line_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment" (
    "id" UUID NOT NULL,
    "bill_id" UUID NOT NULL,
    "location_id" UUID NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "amount_cents" INTEGER NOT NULL,
    "tip_cents" INTEGER NOT NULL DEFAULT 0,
    "tendered_cents" INTEGER,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "till_journal" (
    "id" UUID NOT NULL,
    "location_id" UUID NOT NULL,
    "seq" INTEGER NOT NULL DEFAULT 0,
    "kind" TEXT NOT NULL,
    "bill_id" UUID,
    "user_id" UUID NOT NULL,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "till_journal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "bill_visit_id_key" ON "bill"("visit_id");

-- CreateIndex
CREATE INDEX "bill_location_id_status_idx" ON "bill"("location_id", "status");

-- CreateIndex
CREATE INDEX "bill_line_bill_id_idx" ON "bill_line"("bill_id");

-- CreateIndex
CREATE INDEX "payment_bill_id_idx" ON "payment"("bill_id");

-- CreateIndex
CREATE INDEX "payment_location_id_created_at_idx" ON "payment"("location_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "till_journal_location_id_seq_key" ON "till_journal"("location_id", "seq");

-- AddForeignKey
ALTER TABLE "bill_line" ADD CONSTRAINT "bill_line_bill_id_fkey" FOREIGN KEY ("bill_id") REFERENCES "bill"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment" ADD CONSTRAINT "payment_bill_id_fkey" FOREIGN KEY ("bill_id") REFERENCES "bill"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Dutch btw rates; 0 for items without btw.
ALTER TABLE "dish" ADD CONSTRAINT "dish_vat_rate_check" CHECK ("vat_rate" IN (0, 9, 21));
ALTER TABLE "bill_line" ADD CONSTRAINT "bill_line_vat_rate_check" CHECK ("vat_rate" IN (0, 9, 21));
ALTER TABLE "bill_line" ADD CONSTRAINT "bill_line_quantity_check" CHECK ("quantity" <> 0);

-- ─── Tenant isolation ──────────────────────────────────────────────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['bill', 'bill_line', 'payment', 'till_journal'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (location_id = ANY (app_location_ids())) WITH CHECK (location_id = ANY (app_location_ids()))',
      t);
  END LOOP;
END $$;

-- ─── Append-only: what was sold and paid is never changed, only corrected ──
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['bill_line', 'payment', 'till_journal'] LOOP
    EXECUTE format(
      'CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION reject_change()',
      t || '_append_only', t);
    EXECUTE format(
      'CREATE TRIGGER %I BEFORE TRUNCATE ON %I FOR EACH STATEMENT EXECUTE FUNCTION reject_change()',
      t || '_no_truncate', t);
  END LOOP;
END $$;

-- ─── Journal numbers: 1, 2, 3 ... per location, without gaps ───────────────
-- The lock makes two tills of one location wait for each other, so no number is used twice.
CREATE OR REPLACE FUNCTION till_journal_seq() RETURNS trigger
  LANGUAGE plpgsql AS
$$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('till_journal:' || NEW.location_id::text));
  SELECT coalesce(max(seq), 0) + 1 INTO NEW.seq FROM till_journal WHERE location_id = NEW.location_id;
  RETURN NEW;
END
$$;

CREATE TRIGGER till_journal_seq
  BEFORE INSERT ON till_journal
  FOR EACH ROW EXECUTE FUNCTION till_journal_seq();
