-- Švicarac + playoff while it is played (phase 2, DECISIONS 168, _lib/tournamentStages.ts). Only new columns and
-- checks that every row of today meets, so it can go to production at any time.
-- - TournamentTeam.eliminated_kolo: the team dropped out of Glavna after that Kolo, stored when the next Kolo is
--   published (until then it is counted from the standings)
-- - TournamentTeam.repechage_from / _at / _by: Platili repasaž, the team plays in Repasaž from that Kolo; when and
--   which admin switched it on (as arrived_by)
-- - Round.majority: a playoff table, over as soon as a team has won the majority of its matches_per_round games (1, 3,
--   5, 7 or 9); Round.bracket_slot: its place in the round (1 at the top; in the last round 1 is the final and 2 the
--   match for 3rd place)

-- AlterTable
ALTER TABLE "TournamentTeam" ADD COLUMN "eliminated_kolo" INTEGER,
ADD COLUMN "repechage_from" INTEGER,
ADD COLUMN "repechage_at" TIMESTAMP(3),
ADD COLUMN "repechage_by" INTEGER;

ALTER TABLE "TournamentTeam" ADD CONSTRAINT "TournamentTeam_repechage_by_fkey" FOREIGN KEY ("repechage_by") REFERENCES "Player"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- a repasaž has its time; it is for a Kolo after the one the team dropped after
ALTER TABLE "TournamentTeam" ADD CONSTRAINT "TournamentTeam_repechage_check" CHECK (
  ("repechage_from" IS NULL) = ("repechage_at" IS NULL)
  AND ("eliminated_kolo" IS NULL OR "eliminated_kolo" >= 1)
  AND ("repechage_from" IS NULL OR "repechage_from" >= 2)
  AND ("eliminated_kolo" IS NULL OR "repechage_from" IS NULL OR "repechage_from" > "eliminated_kolo")
);

-- AlterTable
ALTER TABLE "Round" ADD COLUMN "majority" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "bracket_slot" INTEGER;

-- a playoff table has its place; a Swiss table none
ALTER TABLE "Round" ADD CONSTRAINT "Round_bracket_slot_check" CHECK (
  ("majority" AND "bracket_slot" IS NOT NULL AND "bracket_slot" >= 1) OR (NOT "majority" AND "bracket_slot" IS NULL)
);

-- a league's and a Swiss table play 1 or 2 games, a playoff table an odd number up to 9 (never 2: no majority)
ALTER TABLE "Round" DROP CONSTRAINT "Round_matches_per_round_check";
ALTER TABLE "Round" ADD CONSTRAINT "Round_matches_per_round_check" CHECK (
  (NOT "majority" AND "matches_per_round" IN (1, 2)) OR ("majority" AND "matches_per_round" IN (1, 3, 5, 7, 9))
);
