-- Karta (Zajednica, REDESIGN_PLAN.md package 4): where a place is, read from its Google Maps link. Additive and
-- nullable: a place without them isn't on Karta.
ALTER TABLE "Location" ADD COLUMN "lat" DOUBLE PRECISION, ADD COLUMN "lng" DOUBLE PRECISION;
