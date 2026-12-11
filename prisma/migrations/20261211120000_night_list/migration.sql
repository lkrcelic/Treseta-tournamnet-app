/*
  Ekipe večeri (EKIPE_VECERI_PLAN.md, DECISIONS 147): a league night can be for the teams on its list only (the finale
  of the top 16). Additive: every night stays as it is (selected_only false: every team of the league plays it).

  - LeagueNight.selected_only: only the teams on the night's list see and play it.
  - LeagueNight.selected_count: the N of the last Odaberi prvih N (Natjecanja's "Top 16"); null: not taken from the
    standings.
  - LeagueNightSelected: the night's list, one row a team. It moves with its night and goes with it; going back to
    every team keeps it.
*/

-- AlterTable
ALTER TABLE "LeagueNight" ADD COLUMN     "selected_only" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "selected_count" INTEGER;

ALTER TABLE "LeagueNight" ADD CONSTRAINT "LeagueNight_selected_count_check" CHECK ("selected_count" IS NULL OR "selected_count" BETWEEN 2 AND 500);

-- CreateTable
CREATE TABLE "LeagueNightSelected" (
    "league_id" INTEGER NOT NULL,
    "night" DATE NOT NULL,
    "team_id" INTEGER NOT NULL,
    "added_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeagueNightSelected_pkey" PRIMARY KEY ("league_id","night","team_id")
);

-- CreateIndex
CREATE INDEX "LeagueNightSelected_team_id_idx" ON "LeagueNightSelected"("team_id");

-- AddForeignKey
ALTER TABLE "LeagueNightSelected" ADD CONSTRAINT "LeagueNightSelected_league_id_night_fkey" FOREIGN KEY ("league_id", "night") REFERENCES "LeagueNight"("league_id", "night") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeagueNightSelected" ADD CONSTRAINT "LeagueNightSelected_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "Team"("team_id") ON DELETE CASCADE ON UPDATE CASCADE;
