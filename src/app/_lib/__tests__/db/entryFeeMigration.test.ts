import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {after, test} from "node:test";
import {prisma} from "@/app/_lib/prisma";

// Migration 20261214120000_entry_fee_per_team (DECISIONS 156): Kotizacija is per team from 14.12.2026, so every
// tournament's amount is doubled and a team pays what it paid before, up to the 999 € the fee's CHECK allows. The
// migration's own SQL runs, unchanged, on a copy of the Tournament table with its constraints (Tournament_entry_fee_check
// among them) in a schema of this file's own, so no other row in the database is read or changed. Run with
// `npm run test:db` and DATABASE_URL on a throwaway database with the migrations applied.

const schema = `feemig_${Date.now()}`;
const migration = readFileSync(join(process.cwd(), "prisma/migrations/20261214120000_entry_fee_per_team/migration.sql"), "utf8");
const statements = migration
  .split("\n")
  .filter((line) => !line.trim().startsWith("--"))
  .join("\n")
  .split(/;\s*\n/)
  .map((s) => s.trim())
  .filter(Boolean);

after(async () => {
  await prisma.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
  await prisma.$disconnect();
});

test("20 € po igraču becomes 40 € po ekipi, a tournament without a fee stays without one, and 500 € or more becomes 999 €", async () => {
  const fees = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
    await tx.$executeRawUnsafe(`SET LOCAL search_path TO "${schema}"`);
    await tx.$executeRawUnsafe(`CREATE TABLE "Tournament" (LIKE public."Tournament" INCLUDING DEFAULTS INCLUDING CONSTRAINTS)`);
    for (const [id, fee] of [[1, 20], [2, 0], [3, 15], [4, 499], [5, 500], [6, 999]]) {
      await tx.$executeRawUnsafe(`INSERT INTO "Tournament" ("tournament_id", "tournament_name", "date", "entry_fee") VALUES ($1, 'turnir', DATE '2026-12-20', $2)`, id, fee);
    }
    for (const s of statements) await tx.$executeRawUnsafe(s);
    return tx.$queryRawUnsafe<{tournament_id: number; entry_fee: number}[]>(`SELECT "tournament_id", "entry_fee" FROM "Tournament" ORDER BY 1`);
  });
  assert.deepEqual(
    fees.map((r) => [r.tournament_id, r.entry_fee]),
    [[1, 40], [2, 0], [3, 30], [4, 998], [5, 999], [6, 999]],
  );
});
