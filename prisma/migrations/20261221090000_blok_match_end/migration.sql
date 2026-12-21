-- Kraj partije in Trešeta blok (Treseta only; the user 20.12., canvas "Nova partija (Kraj partije)"): a serija plays
-- "s ovim dosta" (as every serija did before) or "na prolaz", as a tournament's matches may (Tournament.match_end).

-- AlterTable
ALTER TABLE "BlokSeries" ADD COLUMN "match_end" "MatchEnd" NOT NULL DEFAULT 'S_OVIM_DOSTA';
