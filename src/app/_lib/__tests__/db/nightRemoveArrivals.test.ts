import assert from "node:assert/strict";
import {after, before, test} from "node:test";
import {prisma} from "@/app/_lib/prisma";
import {NIGHT_HAS_ARRIVALS_ERROR} from "@/app/_interfaces/league";
import {listLeagueNights, removeLeagueNight} from "@/app/_lib/service/league/nights";

// Makni večer (Datumi, #113): a night teams have already checked in for (Tu smo) isn't empty, so it is removed only
// when the admin confirmed it (with_arrivals); Datumi learns how many teams are in from the night's `arrivals` (a team
// that left with Odlazimo isn't counted). An empty night still goes at once. Run with `npm run test:db` on a throwaway
// database.

const tag = `nra${Date.now()}`;
const IN = "2026-12-07";
const EMPTY = "2026-12-14";
const night = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
let league = 0;
const teams: number[] = [];

before(async () => {
  league = (await prisma.league.create({data: {league_name: `${tag} liga`, rounds_per_night: 2}})).league_id;
  for (const name of ["A", "B", "C"]) teams.push((await prisma.team.create({data: {team_name: `${tag} ${name}`}})).team_id);
  await prisma.leagueNight.createMany({data: [IN, EMPTY].map((d) => ({league_id: league, night: night(d)}))});
  // A and B are in; C said Tu smo and then left
  await prisma.leagueArrival.createMany({
    data: [
      {league_id: league, night: night(IN), team_id: teams[0]},
      {league_id: league, night: night(IN), team_id: teams[1], by_admin: true},
      {league_id: league, night: night(IN), team_id: teams[2], left_at: new Date()},
    ],
  });
});

after(async () => {
  await prisma.league.deleteMany({where: {league_id: league}});
  await prisma.team.deleteMany({where: {team_id: {in: teams}}});
  await prisma.$disconnect();
});

const dates = async () => (await prisma.leagueNight.findMany({where: {league_id: league}, orderBy: {night: "asc"}})).map((n) => n.night.toISOString().slice(0, 10));

test("Datumi counts the teams that are in for each night, not one that left", async () => {
  const rows = await listLeagueNights(league);
  assert.deepEqual(
    rows?.map((n) => [n.date, n.arrivals]),
    [
      [IN, 2],
      [EMPTY, 0],
    ]
  );
});

test("a night with arrivals isn't removed unasked; once the admin confirms it, it goes", async () => {
  await assert.rejects(removeLeagueNight(league, IN), {message: NIGHT_HAS_ARRIVALS_ERROR});
  assert.deepEqual(await dates(), [IN, EMPTY]);
  assert.equal(await removeLeagueNight(league, IN, false, true), true);
  assert.deepEqual(await dates(), [EMPTY]);
});

test("an empty night still goes at once", async () => {
  assert.equal(await removeLeagueNight(league, EMPTY), true);
  assert.deepEqual(await dates(), []);
});
