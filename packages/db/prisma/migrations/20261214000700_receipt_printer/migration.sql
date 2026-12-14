-- A receipt printer at the till prints receipts and opens the cash drawer.
ALTER TYPE "PrintJobKind" ADD VALUE 'RECEIPT';
ALTER TYPE "PrintJobKind" ADD VALUE 'DRAWER';

ALTER TABLE "print_job" ADD COLUMN "bill_id" UUID;
ALTER TABLE "print_job" ADD CONSTRAINT "print_job_bill_id_fkey"
  FOREIGN KEY ("bill_id") REFERENCES "bill"("id") ON DELETE SET NULL ON UPDATE CASCADE;
