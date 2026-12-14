-- Specials and weekly cards: a card can be valid from and until a day ("YYYY-MM-DD"), both optional.
ALTER TABLE "menu" ADD COLUMN "starts_on" TEXT;
ALTER TABLE "menu" ADD COLUMN "ends_on" TEXT;
