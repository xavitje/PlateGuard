-- Breakfast, lunch and dinner as separate cards: their order and the times service opens them.
ALTER TABLE "menu" ADD COLUMN "sort_order" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "menu" ADD COLUMN "from_time" TEXT;
ALTER TABLE "menu" ADD COLUMN "until_time" TEXT;
