import assert from "node:assert/strict";
import {after, before, mock, test} from "node:test";
import {prisma} from "@/app/_lib/prisma";
import {assertHereTonight, assertNovoKoloOpen, leagueArrivals} from "@/app/_lib/service/league/arrival";
import {InvalidResultError} from "@/app/_lib/validation/validateResult";

// Novo kolo opens with the night's Okupljanje (DECISIONS 153). Piatnik on 14.12.2026: a Monday the league doesn't play,
// with Wednesday 16.12. in Datumi for the top teams only (Okupljanje 18:30, start 19:00). Before the fix Novo kolo showed
// Monday with every team of the league and took the admin's Potvrdi dolazak. Run with `npm run test:db` on a throwaway
// database.

const tag = `nk${Date.now()}`;
const WEDNESDAY = new Date("2026-12-16T00:00:00.000Z");
let league = 0;
let past = 0;
const teams: number[] = [];

const at = (iso: string) => mock.timers.setTime(new Date(iso).getTime());
const refused = (message: string) => (e: Error) => e instanceof InvalidResultError && e.message === message;

before(async () => {
  league = (await prisma.league.create({data: {league_name: `${tag} liga`, rounds_per_night: 2, start_time: "19:00", gathering_time: "18:30"}})).league_id;
  // a league whose nights are all behind it: it plays any night, as in DECISIONS 146
  past = (await prisma.league.create({data: {league_name: `${tag} prošla`, rounds_per_night: 2, start_time: "19:00"}})).league_id;
  await prisma.leagueNight.create({data: {league_id: past, night: new Date("2026-12-02T00:00:00.000Z")}});
  for (const name of ["Adut", "Bura", "Kvarta"]) {
    const team = await prisma.team.create({data: {team_name: `${tag} ${name}`}});
    teams.push(team.team_id);
    for (const league_id of [league, past]) await prisma.leagueTeam.create({data: {league_id, team_id: team.team_id}});
  }
  await prisma.leagueNight.create({data: {league_id: league, night: new Date("2026-12-02T00:00:00.000Z")}});
  await prisma.leagueNight.create({data: {league_id: league, night: WEDNESDAY, selected_only: true, selected_count: 2}});
  await prisma.leagueNightSelected.createMany({data: [teams[0], teams[1]].map((team_id) => ({league_id: league, night: WEDNESDAY, team_id}))});
  mock.timers.enable({apis: ["Date"], now: new Date("2026-12-14T13:00:00.000Z")});
});

after(async () => {
  mock.timers.reset();
  await prisma.league.deleteMany({where: {league_id: {in: [league, past]}}});
  await prisma.team.deleteMany({where: {team_id: {in: teams}}});
  await prisma.$disconnect();
});

test("on a day the league doesn't play, Novo kolo is its next night, with that night's list, closed until its Okupljanje", async () => {
  at("2026-12-14T13:00:00.000Z");
  const monday = await leagueArrivals(league);
  assert.equal(monday.night, "2026-12-16");
  assert.equal(monday.opens, "2026-12-16T17:30:00.000Z");
  assert.equal(monday.window?.start, "2026-12-16T18:00:00.000Z");
  assert.deepEqual(monday.list, {team_ids: [teams[0], teams[1]].sort((a, b) => a - b), top: 2});
  const refusal = "Liga večeras ne igra. Novo kolo se otvara s okupljanjem, sri 16. 12. u 18:30.";
  await assert.rejects(assertNovoKoloOpen(league), refused(refusal));
  // Kreiraj kolo too, before it asks who is here
  await assert.rejects(assertHereTonight(league, [teams[0], teams[1]]), refused(refusal));
});

test("on the night itself Novo kolo opens at the Okupljanje", async () => {
  at("2026-12-16T17:00:00.000Z");
  assert.equal((await leagueArrivals(league)).opens, "2026-12-16T17:30:00.000Z");
  await assert.rejects(assertNovoKoloOpen(league), refused("Novo kolo se otvara s okupljanjem u 18:30."));
  at("2026-12-16T17:30:00.000Z");
  const open = await leagueArrivals(league);
  assert.equal(open.night, "2026-12-16");
  assert.equal(open.opens, null);
  await assertNovoKoloOpen(league);
  // open, it asks who is here: nobody yet
  await assert.rejects(assertHereTonight(league, [teams[0], teams[1]]), (e: Error) => e.message.includes("nisu tu"));
});

test("a league with no night in Datumi from tonight on is open, as before", async () => {
  at("2026-12-14T13:00:00.000Z");
  const any = await leagueArrivals(past);
  assert.equal(any.night, "2026-12-14");
  assert.equal(any.opens, null);
  await assertNovoKoloOpen(past);
});
