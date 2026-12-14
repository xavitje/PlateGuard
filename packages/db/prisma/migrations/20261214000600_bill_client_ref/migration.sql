-- A bar sale made offline carries the id the device gave it, so sending it twice books it once.
ALTER TABLE "bill" ADD COLUMN "client_ref" UUID;
CREATE UNIQUE INDEX "bill_location_id_client_ref_key" ON "bill"("location_id", "client_ref");
