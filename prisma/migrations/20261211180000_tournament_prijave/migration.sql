/*
  Turnir · Prijave kao jedna tablica (EKIPE_VECERI_PLAN.md paket 4, DECISIONS 148). Additive: every entry stays as it is.

  - TournamentExclusion.LEFT: the admin's Otišli once Kolo 1 is out excludes the team with this reason (Otišla).
  - TournamentTeam.left_at: when a team left before Kolo 1 (the admin's Otišli) or pressed Odlazimo (Otišla · 17:50).
  - TournamentRemovedEntry: Obrisane prijave, a team taken off a tournament before it started (the admin's bin or the
    team's own Odjavi se), so the admin sees it and can put it back. The entry row itself is still deleted.
*/

-- AlterEnum
ALTER TYPE "TournamentExclusion" ADD VALUE 'LEFT';

-- AlterTable
ALTER TABLE "TournamentTeam" ADD COLUMN     "left_at" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "TournamentRemovedEntry" (
    "tournament_id" INTEGER NOT NULL,
    "team_id" INTEGER NOT NULL,
    "removed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "by_admin" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "TournamentRemovedEntry_pkey" PRIMARY KEY ("tournament_id","team_id")
);

-- CreateIndex
CREATE INDEX "TournamentRemovedEntry_team_id_idx" ON "TournamentRemovedEntry"("team_id");

-- AddForeignKey
ALTER TABLE "TournamentRemovedEntry" ADD CONSTRAINT "TournamentRemovedEntry_tournament_id_fkey" FOREIGN KEY ("tournament_id") REFERENCES "Tournament"("tournament_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TournamentRemovedEntry" ADD CONSTRAINT "TournamentRemovedEntry_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "Team"("team_id") ON DELETE CASCADE ON UPDATE CASCADE;
