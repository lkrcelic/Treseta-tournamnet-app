-- Trešeta blok (Bela's REDESIGN_PLAN.md package 5, Treseta's REDESIGN_SYNC_PLAN.md Phase 3): its serije, partije,
-- players and hands, and Izreka dana. Bela's bela_blok with Treseta's hand (points, zvanja 3 and 4 by count, a custom
-- hand and its "s ovim dosta") and targets (31, 41, 51). Additive: new types, new tables and their indexes only;
-- nothing existing changes.

-- CreateEnum
CREATE TYPE "BlokKind" AS ENUM ('MI_VI', 'TEAMS');

-- CreateEnum
CREATE TYPE "SayingStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
-- Treseta's suits (Bela: HERC, KARO, PIK, TREF)
CREATE TYPE "CardSuit" AS ENUM ('SPADE', 'KOPE', 'BATE', 'DINARI');

-- CreateTable
CREATE TABLE "BlokSeries" (
    "id" SERIAL NOT NULL,
    "kind" "BlokKind" NOT NULL,
    "owner_id" INTEGER,
    "team1_id" INTEGER,
    "team2_id" INTEGER,
    "target" INTEGER NOT NULL,
    "declarations" BOOLEAN NOT NULL,
    "public_id" VARCHAR(32) NOT NULL,
    "created_by" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BlokSeries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BlokGame" (
    "id" SERIAL NOT NULL,
    "series_id" INTEGER NOT NULL,
    "score1" INTEGER NOT NULL DEFAULT 0,
    "score2" INTEGER NOT NULL DEFAULT 0,
    "winner" INTEGER,
    "finished_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "played_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "public_id" VARCHAR(32) NOT NULL,

    CONSTRAINT "BlokGame_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BlokGamePlayer" (
    "game_id" INTEGER NOT NULL,
    "player_id" INTEGER NOT NULL,
    "side" INTEGER NOT NULL,

    CONSTRAINT "BlokGamePlayer_pkey" PRIMARY KEY ("game_id","player_id")
);

-- CreateTable
CREATE TABLE "BlokHand" (
    "id" SERIAL NOT NULL,
    "game_id" INTEGER NOT NULL,
    "game_points1" INTEGER NOT NULL,
    "game_points2" INTEGER NOT NULL,
    "team1_zvanja3" INTEGER NOT NULL DEFAULT 0,
    "team1_zvanja4" INTEGER NOT NULL DEFAULT 0,
    "team2_zvanja3" INTEGER NOT NULL DEFAULT 0,
    "team2_zvanja4" INTEGER NOT NULL DEFAULT 0,
    "total_points1" INTEGER NOT NULL,
    "total_points2" INTEGER NOT NULL,
    "custom" BOOLEAN NOT NULL DEFAULT false,
    "dosta_side" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BlokHand_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Saying" (
    "id" SERIAL NOT NULL,
    "text" VARCHAR(120) NOT NULL,
    "suit" "CardSuit" NOT NULL,
    "author_id" INTEGER,
    "show_username" BOOLEAN NOT NULL DEFAULT true,
    "status" "SayingStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_at" TIMESTAMP(3),
    "decided_by" INTEGER,

    CONSTRAINT "Saying_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BlokSeries_public_id_key" ON "BlokSeries"("public_id");

-- CreateIndex
CREATE INDEX "BlokSeries_team1_id_idx" ON "BlokSeries"("team1_id");

-- CreateIndex
CREATE INDEX "BlokSeries_team2_id_idx" ON "BlokSeries"("team2_id");

-- CreateIndex
CREATE UNIQUE INDEX "BlokGame_public_id_key" ON "BlokGame"("public_id");

-- CreateIndex
CREATE INDEX "BlokGame_series_id_idx" ON "BlokGame"("series_id");

-- CreateIndex
CREATE INDEX "BlokGamePlayer_player_id_idx" ON "BlokGamePlayer"("player_id");

-- CreateIndex
CREATE INDEX "BlokHand_game_id_idx" ON "BlokHand"("game_id");

-- CreateIndex
CREATE INDEX "Saying_status_decided_at_idx" ON "Saying"("status", "decided_at");

-- CreateIndex
CREATE INDEX "Saying_author_id_status_idx" ON "Saying"("author_id", "status");

-- AddForeignKey
ALTER TABLE "BlokSeries" ADD CONSTRAINT "BlokSeries_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BlokSeries" ADD CONSTRAINT "BlokSeries_team1_id_fkey" FOREIGN KEY ("team1_id") REFERENCES "Team"("team_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BlokSeries" ADD CONSTRAINT "BlokSeries_team2_id_fkey" FOREIGN KEY ("team2_id") REFERENCES "Team"("team_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BlokSeries" ADD CONSTRAINT "BlokSeries_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "Player"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BlokGame" ADD CONSTRAINT "BlokGame_series_id_fkey" FOREIGN KEY ("series_id") REFERENCES "BlokSeries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BlokGamePlayer" ADD CONSTRAINT "BlokGamePlayer_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "BlokGame"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BlokGamePlayer" ADD CONSTRAINT "BlokGamePlayer_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BlokHand" ADD CONSTRAINT "BlokHand_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "BlokGame"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Saying" ADD CONSTRAINT "Saying_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "Player"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Saying" ADD CONSTRAINT "Saying_decided_by_fkey" FOREIGN KEY ("decided_by") REFERENCES "Player"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- One Mi · Vi a player (answer 36): starting a new one replaces the old one
CREATE UNIQUE INDEX "BlokSeries_one_mi_vi" ON "BlokSeries"("owner_id") WHERE "kind" = 'MI_VI';

-- One unfinished partija a serija: Nova partija on a serija with one continues it
CREATE UNIQUE INDEX "BlokGame_one_open" ON "BlokGame"("series_id") WHERE "finished_at" IS NULL;

-- Mi · Vi is a player's and has no teams; a team serija has two different teams and no owner
ALTER TABLE "BlokSeries" ADD CONSTRAINT "BlokSeries_sides_check" CHECK (
  ("kind" = 'MI_VI' AND "owner_id" IS NOT NULL AND "team1_id" IS NULL AND "team2_id" IS NULL)
  OR ("kind" = 'TEAMS' AND "owner_id" IS NULL AND "team1_id" IS NOT NULL AND "team2_id" IS NOT NULL AND "team1_id" <> "team2_id")
);
ALTER TABLE "BlokSeries" ADD CONSTRAINT "BlokSeries_target_check" CHECK ("target" IN (31, 41, 51));

-- a partija is finished with its winner, or played with neither
ALTER TABLE "BlokGame" ADD CONSTRAINT "BlokGame_winner_check" CHECK (
  ("winner" IS NULL AND "finished_at" IS NULL) OR ("winner" IN (1, 2) AND "finished_at" IS NOT NULL)
);
ALTER TABLE "BlokGame" ADD CONSTRAINT "BlokGame_score_check" CHECK ("score1" >= 0 AND "score2" >= 0);

ALTER TABLE "BlokGamePlayer" ADD CONSTRAINT "BlokGamePlayer_side_check" CHECK ("side" IN (1, 2));

-- "s ovim dosta" only on a custom hand, and a custom hand has no zvanja (BELA_SYNC.md · Game rules)
ALTER TABLE "BlokHand" ADD CONSTRAINT "BlokHand_dosta_check" CHECK ("dosta_side" IS NULL OR ("dosta_side" IN (1, 2) AND "custom"));
ALTER TABLE "BlokHand" ADD CONSTRAINT "BlokHand_points_check" CHECK (
  "game_points1" >= 0 AND "game_points2" >= 0 AND "total_points1" >= 0 AND "total_points2" >= 0
  AND (("custom" AND "game_points1" <= 99 AND "game_points2" <= 99) OR (NOT "custom" AND "game_points1" + "game_points2" = 11))
);
ALTER TABLE "BlokHand" ADD CONSTRAINT "BlokHand_zvanja_check" CHECK (
  "team1_zvanja3" >= 0 AND "team1_zvanja4" >= 0 AND "team2_zvanja3" >= 0 AND "team2_zvanja4" >= 0
  AND (NOT "custom" OR "team1_zvanja3" + "team1_zvanja4" + "team2_zvanja3" + "team2_zvanja4" = 0)
);

ALTER TABLE "Saying" ADD CONSTRAINT "Saying_text_check" CHECK (char_length(btrim("text")) BETWEEN 1 AND 120);
-- decided together: an approved or rejected saying has its time
ALTER TABLE "Saying" ADD CONSTRAINT "Saying_decided_check" CHECK (("status" = 'PENDING') = ("decided_at" IS NULL));
