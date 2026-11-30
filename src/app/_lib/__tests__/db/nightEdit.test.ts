import assert from "node:assert/strict";
import {after, before, mock, test} from "node:test";
import {prisma} from "@/app/_lib/prisma";
import {MOVE_TO_PAST_ERROR, PAST_NIGHT_ERROR} from "@/app/_interfaces/league";
import {updateLeagueNight} from "@/app/_lib/service/league/nights";

// Uredi večer (Datumi): a night still to be played may change its Broj kola, time and place; one that has passed may
// not. A league night lasts until 08:00 the next morning (DECISIONS 104), so after midnight tonight's night is still to
// be played (it was refused from 00:00, by the calendar day), and a night may move to it (Datumi offers it: the form's
// and the server's "today" are both the league night). Run with `npm run test:db` on a throwaway database.

const tag = `ne${Date.now()}`;
const NIGHT = "2026-11-29";
// a night still to come, moved in the second test
const LATER = "2026-12-06";
let league = 0;

before(async () => {
  league = (await prisma.league.create({data: {league_name: `${tag} liga`, rounds_per_night: 2}})).league_id;
  await prisma.leagueNight.create({data: {league_id: league, night: new Date(`${NIGHT}T00:00:00.000Z`)}});
  await prisma.leagueNight.create({data: {league_id: league, night: new Date(`${LATER}T00:00:00.000Z`)}});
});

after(async () => {
  mock.timers.reset();
  await prisma.league.deleteMany({where: {league_id: league}});
  await prisma.$disconnect();
});

test("after midnight, until 08:00, tonight's night is still to be played: its Broj kola changes; from 08:00 it has passed", async () => {
  // 01:30 in Zagreb on 30.11.: the night of 29.11. is still on
  mock.timers.enable({apis: ["Date"], now: new Date("2026-11-30T00:30:00.000Z")});
  const saved = () => prisma.leagueNight.findUniqueOrThrow({where: {league_id_night: {league_id: league, night: new Date(`${NIGHT}T00:00:00.000Z`)}}});
  await updateLeagueNight(league, NIGHT, {rounds_per_night: 3});
  assert.equal((await saved()).rounds_per_night, 3);
  // 08:30 in Zagreb: the night is over, and it keeps its Broj kola
  mock.timers.setTime(new Date("2026-11-30T07:30:00.000Z").getTime());
  await assert.rejects(updateLeagueNight(league, NIGHT, {rounds_per_night: 4}), {message: PAST_NIGHT_ERROR});
  assert.equal((await saved()).rounds_per_night, 3);
  mock.timers.reset();
});

test("after midnight, until 08:00, a night moves to tonight's night, as Datumi offers it; not to the night before", async () => {
  // 01:30 in Zagreb on 1.12.: tonight's night is still 30.11.
  mock.timers.enable({apis: ["Date"], now: new Date("2026-12-01T00:30:00.000Z")});
  await assert.rejects(updateLeagueNight(league, LATER, {date: "2026-11-28"}), {message: MOVE_TO_PAST_ERROR});
  await updateLeagueNight(league, LATER, {date: "2026-11-30"});
  const dates = (await prisma.leagueNight.findMany({where: {league_id: league}, orderBy: {night: "asc"}})).map((n) => n.night.toISOString().slice(0, 10));
  assert.deepEqual(dates, [NIGHT, "2026-11-30"]);
  mock.timers.reset();
});
