-- Novo kolo's draft no longer keeps who sits out: a Kolo is made of the teams that are here (DECISIONS 146). Nothing has
-- read the column since then (DECISIONS 151).
ALTER TABLE "CreateRoundDraft" DROP COLUMN "sitting_out";
