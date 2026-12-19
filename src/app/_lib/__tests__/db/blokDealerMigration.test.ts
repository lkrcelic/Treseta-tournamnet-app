import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {after, test} from "node:test";
import {prisma} from "@/app/_lib/prisma";

// The data part of migration 20261219120000_blok_dealer (Tko miješa, DECISIONS 179): every partija being played gets a
// random dealer, one of the four seats (0–3), and a finished partija keeps none. The migration's own SQL runs, unchanged,
// on a BlokGame table in a schema of this file's own, so no other row in the database is read or changed. Run with
// `npm run test:db` and DATABASE_URL on a throwaway database with the migrations applied.

const schema = `dealmig_${Date.now()}`;
// read as LF, whatever line ends the checkout has
const migration = readFileSync(join(process.cwd(), "prisma/migrations/20261219120000_blok_dealer/migration.sql"), "utf8").replace(/\r\n/g, "\n");
const dataPart = migration.slice(migration.indexOf("-- a partija being played now gets a random dealer"));

after(async () => {
  await prisma.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
  await prisma.$disconnect();
});

test("each partija being played gets a random seat 0–3 as its dealer; a finished partija keeps none", async () => {
  assert.ok(dataPart.includes("UPDATE"), "the migration has its data part");
  const open = 60;
  const rows = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
    await tx.$executeRawUnsafe(`SET LOCAL search_path TO "${schema}"`);
    // the table as it was before the migration's data part: its new column there and empty
    await tx.$executeRawUnsafe(`CREATE TABLE "BlokGame" ("id" SERIAL PRIMARY KEY, "finished_at" TIMESTAMP(3), "dealer" INTEGER)`);
    await tx.$executeRawUnsafe(`INSERT INTO "BlokGame" ("finished_at") SELECT NULL FROM generate_series(1, ${open})`);
    await tx.$executeRawUnsafe(`INSERT INTO "BlokGame" ("finished_at") SELECT now() FROM generate_series(1, 5)`);
    for (const statement of dataPart.split("\n").filter((l) => !l.trim().startsWith("--")).join("\n").split(/;\s*\n?/).map((s) => s.trim()).filter(Boolean)) {
      await tx.$executeRawUnsafe(statement);
    }
    return tx.$queryRawUnsafe<{finished: boolean; dealer: number | null}[]>(`SELECT "finished_at" IS NOT NULL AS finished, "dealer" FROM "BlokGame"`);
  });
  const played = rows.filter((r) => !r.finished);
  assert.equal(played.length, open);
  assert.ok(played.every((r) => r.dealer != null && r.dealer >= 0 && r.dealer <= 3), "every open partija has a seat 0–3");
  // random, not one seat for all: 60 partije land on at least two seats
  assert.ok(new Set(played.map((r) => r.dealer)).size >= 2);
  assert.ok(rows.filter((r) => r.finished).every((r) => r.dealer == null), "a finished partija keeps no dealer");
});
