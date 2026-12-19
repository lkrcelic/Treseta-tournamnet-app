-- Tko miješa (dizajn B, the user 19.12.; _lib/blok/dealer.ts): a serija's direction of the deal, the seat that deals a
-- partija's next hand and the seat that dealt each hand. Seats are 0–3 as side 1's phone sees the table: 0 Ja,
-- 1 Lijevi protivnik, 2 Partner, 3 Desni protivnik.

-- AlterTable
ALTER TABLE "BlokSeries" ADD COLUMN "deal_dir" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "BlokGame" ADD COLUMN "dealer" INTEGER;
ALTER TABLE "BlokHand" ADD COLUMN "dealer" INTEGER;

ALTER TABLE "BlokSeries" ADD CONSTRAINT "BlokSeries_deal_dir_check" CHECK ("deal_dir" IN (1, -1));
ALTER TABLE "BlokGame" ADD CONSTRAINT "BlokGame_dealer_check" CHECK ("dealer" IS NULL OR "dealer" BETWEEN 0 AND 3);
ALTER TABLE "BlokHand" ADD CONSTRAINT "BlokHand_dealer_check" CHECK ("dealer" IS NULL OR "dealer" BETWEEN 0 AND 3);

-- a partija being played now gets a random dealer, as a new serija's first partija does
UPDATE "BlokGame" SET "dealer" = floor(random() * 4)::int WHERE "finished_at" IS NULL;
