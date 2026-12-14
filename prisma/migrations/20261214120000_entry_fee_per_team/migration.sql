-- Kotizacija is per team from now on, no longer per player, like the repasaž (the user, 14.12.2026, DECISIONS 156).
-- Every tournament's amount is doubled, so a team pays what it paid before: 20 € po igraču is 40 € po ekipi. A fee of
-- 500 € or more (none on 14.12.: production's highest was 7 €) becomes 999 €, the most Tournament_entry_fee_check
-- takes, so the migration can't fail.
UPDATE "Tournament" SET "entry_fee" = LEAST("entry_fee" * 2, 999) WHERE "entry_fee" > 0;
