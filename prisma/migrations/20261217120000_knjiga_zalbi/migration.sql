-- Knjiga žalbi (KNJIGA_ZALBI_PLAN.md): a player's complaints to the admin and their messages. Additive: a new type,
-- two new tables and their indexes; nothing existing changes.

-- CreateEnum
CREATE TYPE "ComplaintStatus" AS ENUM ('OPEN', 'RESOLVED');

-- CreateTable
CREATE TABLE "Complaint" (
    "id" SERIAL NOT NULL,
    "player_id" INTEGER NOT NULL,
    "title" VARCHAR(60) NOT NULL,
    "status" "ComplaintStatus" NOT NULL DEFAULT 'OPEN',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_message_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_from_admin" BOOLEAN NOT NULL DEFAULT false,
    "player_read_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMP(3),
    "resolved_by" INTEGER,

    CONSTRAINT "Complaint_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ComplaintMessage" (
    "id" SERIAL NOT NULL,
    "complaint_id" INTEGER NOT NULL,
    "author_id" INTEGER,
    "from_admin" BOOLEAN NOT NULL,
    "text" VARCHAR(1000) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ComplaintMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Complaint_player_id_last_message_at_idx" ON "Complaint"("player_id", "last_message_at");

-- CreateIndex
CREATE INDEX "Complaint_status_last_from_admin_idx" ON "Complaint"("status", "last_from_admin");

-- CreateIndex
CREATE INDEX "ComplaintMessage_complaint_id_created_at_idx" ON "ComplaintMessage"("complaint_id", "created_at");

-- AddForeignKey
ALTER TABLE "Complaint" ADD CONSTRAINT "Complaint_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Complaint" ADD CONSTRAINT "Complaint_resolved_by_fkey" FOREIGN KEY ("resolved_by") REFERENCES "Player"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComplaintMessage" ADD CONSTRAINT "ComplaintMessage_complaint_id_fkey" FOREIGN KEY ("complaint_id") REFERENCES "Complaint"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComplaintMessage" ADD CONSTRAINT "ComplaintMessage_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "Player"("id") ON DELETE SET NULL ON UPDATE CASCADE;


ALTER TABLE "Complaint" ADD CONSTRAINT "Complaint_title_check" CHECK (char_length(btrim("title")) BETWEEN 1 AND 60);
ALTER TABLE "ComplaintMessage" ADD CONSTRAINT "ComplaintMessage_text_check" CHECK (char_length(btrim("text")) BETWEEN 1 AND 1000);
-- resolved together: a closed complaint has its time
ALTER TABLE "Complaint" ADD CONSTRAINT "Complaint_resolved_check" CHECK (("status" = 'RESOLVED') = ("resolved_at" IS NOT NULL));
