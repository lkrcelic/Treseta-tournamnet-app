import assert from "node:assert/strict";
import {after, before, beforeEach, mock, test} from "node:test";
import {prisma} from "@/app/_lib/prisma";
import {assertHereTonight, leagueArrivals, setArrivals, teamArrivalAction} from "@/app/_lib/service/league/arrival";
import {banTeam} from "@/app/_lib/service/bans/bans";
import {InvalidResultError} from "@/app/_lib/validation/validateResult";

// Every league confirms arrivals (DECISIONS 146): the admin's Potvrdi dolazak, Otišli and Vrati ekipu work tonight in a
// league without a start time, also on a night not in its Datumi, while a player's Tu smo still needs a start time; and
// Novo kolo refuses a team that isn't here, naming it. The clock is 19:30 in Zagreb on 29.11. Run with `npm run test:db`
// on a throwaway database.

const tag = `an${Date.now()}`;
const NIGHT = new Date("2026-11-29T00:00:00.000Z");
let withNight = 0;
let noNights = 0;
const teams: number[] = [];
const names: string[] = [];
let player = 0;
let admin = 0;

before(async () => {
  player = (await prisma.player.create({data: {username: `${tag}p`, email: `${tag}p@example.com`, password_hash: "x", player_role: "PLAYER", first_name: "P", last_name: tag}})).id;
  admin = (await prisma.player.create({data: {username: `${tag}a`, email: `${tag}a@example.com`, password_hash: "x", player_role: "ADMIN", first_name: "A", last_name: tag}})).id;
  // a league that plays tonight without a start time, and one with no nights in Datumi at all
  withNight = (await prisma.league.create({data: {league_name: `${tag} bez početka`, rounds_per_night: 2}})).league_id;
  await prisma.leagueNight.create({data: {league_id: withNight, night: NIGHT}});
  noNights = (await prisma.league.create({data: {league_name: `${tag} bez večeri`, rounds_per_night: 2}})).league_id;
  for (const name of ["Lav", "Orao", "Vuk"]) {
    const team = await prisma.team.create({data: {team_name: `${tag} ${name}`, ...(name === "Lav" && {teamPlayers: {create: {player_id: player}}})}});
    teams.push(team.team_id);
    names.push(team.team_name);
    for (const league_id of [withNight, noNights]) await prisma.leagueTeam.create({data: {league_id, team_id: team.team_id}});
  }
  mock.timers.enable({apis: ["Date"], now: new Date("2026-11-29T18:30:00.000Z")});
});

beforeEach(async () => {
  await prisma.leagueArrival.deleteMany({where: {league_id: {in: [withNight, noNights]}}});
});

after(async () => {
  mock.timers.reset();
  await prisma.signupBan.deleteMany({where: {team_id: {in: teams}}});
  await prisma.leagueArrival.deleteMany({where: {league_id: {in: [withNight, noNights]}}});
  await prisma.league.deleteMany({where: {league_id: {in: [withNight, noNights]}}});
  await prisma.teamPlayer.deleteMany({where: {team_id: {in: teams}}});
  await prisma.team.deleteMany({where: {team_id: {in: teams}}});
  await prisma.player.deleteMany({where: {id: {in: [player, admin]}}});
  await prisma.$disconnect();
});

const arrivalOf = (leagueId: number, teamId: number) => prisma.leagueArrival.findUnique({where: {league_id_night_team_id: {league_id: leagueId, night: NIGHT, team_id: teamId}}});

test("Potvrdi dolazak in a league without a start time marks the team here at the admin's time, and Novo kolo sees it", async () => {
  const answer = await setArrivals(withNight, [teams[0]], true);
  assert.equal(answer.window, null, "no start time: no Tu smo for the phones");
  assert.equal(answer.teams[teams[0]]?.here, true);
  assert.equal(answer.teams[teams[0]]?.by_admin, true);
  assert.equal(answer.teams[teams[0]]?.arrived_at, "2026-11-29T18:30:00.000Z");
  assert.equal((await leagueArrivals(withNight)).teams[teams[0]]?.here, true);
});

test("a league with no night in Datumi tonight confirms too", async () => {
  await setArrivals(noNights, [teams[1]], true);
  assert.equal((await arrivalOf(noNights, teams[1]))?.left_at, null);
  assert.equal((await leagueArrivals(noNights)).teams[teams[1]]?.here, true);
});

test("Otišli takes the team out with the time it left, and Vrati ekipu brings it back", async () => {
  await setArrivals(withNight, [teams[0]], true);
  mock.timers.setTime(new Date("2026-11-29T20:10:00.000Z").getTime());
  await setArrivals(withNight, [teams[0]], false);
  const left = await arrivalOf(withNight, teams[0]);
  assert.equal(left?.left_at?.toISOString(), "2026-11-29T20:10:00.000Z");
  assert.equal(left?.left_by_admin, true);
  assert.equal((await leagueArrivals(withNight)).teams[teams[0]]?.here, false);
  await setArrivals(withNight, [teams[0]], true);
  assert.equal((await arrivalOf(withNight, teams[0]))?.left_at, null);
  assert.equal((await leagueArrivals(withNight)).teams[teams[0]]?.here, true);
  mock.timers.setTime(new Date("2026-11-29T18:30:00.000Z").getTime());
});

test("a player's Tu smo still needs a start time", async () => {
  await assert.rejects(teamArrivalAction(withNight, teams[0], {id: player, player_role: "PLAYER"}, "confirm"), /nema vrijeme početka/);
  assert.equal(await arrivalOf(withNight, teams[0]), null);
});

test("Novo kolo refuses the teams that aren't here, naming them, and takes the ones that are", async () => {
  await setArrivals(withNight, [teams[0]], true);
  await assert.rejects(assertHereTonight(withNight, teams), (e: Error) => e instanceof InvalidResultError && e.message.includes(`${names[1]} i ${names[2]} nisu tu`));
  await setArrivals(withNight, [teams[1], teams[2]], true);
  await assertHereTonight(withNight, teams);
  await setArrivals(withNight, [teams[2]], false);
  await assert.rejects(assertHereTonight(withNight, teams), (e: Error) => e.message.includes(`${names[2]} nije tu`));
});

test("a team with a sign-up ban is confirmed like any other: Treseta's league has no bans (Bela: refused)", async () => {
  await banTeam(teams[2], {until: null, reason: "test"}, {id: admin, player_role: "ADMIN"});
  try {
    await setArrivals(withNight, [teams[2]], true);
    assert.notEqual(await arrivalOf(withNight, teams[2]), null);
  } finally {
    await setArrivals(withNight, [teams[2]], false);
    await prisma.signupBan.deleteMany({where: {team_id: teams[2]}});
  }
});
