-- Format turnira (DECISIONS 157, _lib/tournamentFormat.ts): a tournament is Švicarac, as every tournament until now, or
-- Švicarac + playoff, with Ekipa u playoffu, an optional Repasaž at a price per team, and the games of the playoff's
-- matches. Grupe + playoff and Playoff are in the enum already; the server refuses them until they are built.

-- CreateEnum
CREATE TYPE "TournamentFormat" AS ENUM ('SWISS', 'SWISS_PLAYOFF', 'GROUPS_PLAYOFF', 'PLAYOFF');

-- AlterTable
ALTER TABLE "Tournament" ADD COLUMN     "format" "TournamentFormat" NOT NULL DEFAULT 'SWISS',
ADD COLUMN     "playoff_best_of" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
ADD COLUMN     "playoff_size" INTEGER,
ADD COLUMN     "repechage" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "repechage_fee" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "third_place_best_of" INTEGER;

-- Švicarac has no playoff and no repasaž
ALTER TABLE "Tournament" ADD CONSTRAINT "Tournament_swiss_check" CHECK (
  "format" <> 'SWISS' OR (
    "playoff_size" IS NULL AND NOT "repechage" AND "repechage_fee" = 0
    AND coalesce(cardinality("playoff_best_of"), 0) = 0 AND "third_place_best_of" IS NULL
  )
);

-- Švicarac + playoff: two Kolos at least (the last drop out from the 2nd), a playoff of 4, 8, 16 or 32 teams with the
-- games of a match for each of its rounds and for 3rd place
ALTER TABLE "Tournament" ADD CONSTRAINT "Tournament_swiss_playoff_check" CHECK (
  "format" <> 'SWISS_PLAYOFF' OR (
    "rounds" >= 2
    AND "playoff_size" IS NOT NULL AND "playoff_size" IN (4, 8, 16, 32)
    AND "playoff_best_of" IS NOT NULL
    AND cardinality("playoff_best_of") = CASE "playoff_size" WHEN 4 THEN 2 WHEN 8 THEN 3 WHEN 16 THEN 4 WHEN 32 THEN 5 END
    AND "third_place_best_of" IS NOT NULL
  )
);

-- A playoff match is played over an odd number of games, 1 to 9
ALTER TABLE "Tournament" ADD CONSTRAINT "Tournament_best_of_check" CHECK (
  "playoff_best_of" <@ ARRAY[1, 3, 5, 7, 9] AND ("third_place_best_of" IS NULL OR "third_place_best_of" IN (1, 3, 5, 7, 9))
);

-- Repasaž only with Švicarac + playoff, its price 0-999 € and 0 without one
ALTER TABLE "Tournament" ADD CONSTRAINT "Tournament_repechage_check" CHECK (
  "repechage_fee" BETWEEN 0 AND 999 AND ("repechage" OR "repechage_fee" = 0) AND (NOT "repechage" OR "format" = 'SWISS_PLAYOFF')
);
