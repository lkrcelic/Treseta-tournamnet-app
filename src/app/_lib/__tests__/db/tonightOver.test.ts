import assert from "node:assert/strict";
import {after, before, test} from "node:test";
import {prisma} from "@/app/_lib/prisma";
import {BYE_TEAM_ID} from "@/app/_lib/bye";
import {leagueNight} from "@/app/_lib/dates";
import {listLeagueNights, tonightOverLeagues} from "@/app/_lib/service/league/nights";
import {myNightPlaces} from "@/app/_lib/service/league/nightPlaces";

// Natjecanja · Uživo (the user, 29.11.: a league night leaves Uživo as soon as all its Kolos are played): the nights
// read says when tonight's night is played out (`over`, DECISIONS 104's rule, 115), and tonight's place comes with the
// places read from then on. Run with `npm run test:db` and DATABASE_URL on a throwaway database with the migrations
// applied.

const tag = `to${Date.now()}`;
const tonight = leagueNight();
const iso = tonight.toISOString().slice(0, 10);
const lastWeek = new Date(tonight.getTime() - 7 * 24 * 60 * 60 * 1000);
// a night two weeks ago without a Kolo, and next week's, still to come
const twoWeeks = new Date(tonight.getTime() - 14 * 24 * 60 * 60 * 1000);
const nextWeek = new Date(tonight.getTime() + 7 * 24 * 60 * 60 * 1000);
let one = 0;
let two = 0;
let onlyFirst = 0;
let player = 0;
const places: number[] = [];
const teams: Record<"A" | "B" | "C" | "D", number> = {A: 0, B: 0, C: 0, D: 0};

const table = (league: number, night: Date, won: number, lost: number, kolo: number, o: {open?: boolean; slot?: 1 | 2} = {}) =>
  prisma.round.create({
    data: {
      team1_id: won,
      team2_id: lost,
      team1_wins: o.open ? 0 : 2,
      team2_wins: 0,
      open: o.open ?? false,
      round_number: kolo,
      table_number: 1,
      round_date: night,
      status: "PUBLISHED",
      published_at: new Date(),
      location_slot: o.slot ?? null,
      leagueRounds: {create: {league_id: league}},
    },
  });
const close = (id: number) => prisma.round.update({where: {id}, data: {open: false, team1_wins: 2}});
const tonightRow = async (league: number) => (await listLeagueNights(league))!.find((n) => n.date === iso)!;

before(async () => {
  for (const name of ["Kartaš", "Lanterna"]) places.push((await prisma.location.create({data: {name: `${tag} ${name}`}})).location_id);
  player = (await prisma.player.create({data: {username: `${tag}p`, email: `${tag}p@example.com`, password_hash: "x", player_role: "PLAYER", first_name: "P", last_name: tag}})).id;
  for (const name of ["A", "B", "C", "D"] as const) {
    teams[name] = (await prisma.team.create({data: {team_name: `${tag} ${name}`, ...(name === "A" && {teamPlayers: {create: {player_id: player}}})}})).team_id;
  }
  // one place, Broj kola 2 tonight; last week's night, played out
  one = (await prisma.league.create({data: {league_name: `${tag} jedna`, location_id: places[0], rounds_per_night: 2}})).league_id;
  await prisma.leagueNight.createMany({data: [tonight, lastWeek, twoWeeks, nextWeek].map((night) => ({league_id: one, night}))});
  await table(one, lastWeek, teams.A, teams.B, 1);
  await table(one, lastWeek, teams.A, teams.B, 2);
  // two places, both playing the night's two Kola (Treseta: one Broj kola for both places, BELA_SYNC.md · Lokacije;
  // Bela gives the second place its own)
  two = (await prisma.league.create({data: {league_name: `${tag} dvije`, location_id: places[0], rounds_per_night: 2}})).league_id;
  await prisma.leagueNight.create({data: {league_id: two, night: tonight, second_location_id: places[1]}});
  // two places, and Podjela put every team at the first
  onlyFirst = (await prisma.league.create({data: {league_name: `${tag} prva`, location_id: places[0], rounds_per_night: 1}})).league_id;
  await prisma.leagueNight.create({data: {league_id: onlyFirst, night: tonight, second_location_id: places[1]}});
  for (const league of [one, two, onlyFirst]) for (const t of Object.values(teams)) await prisma.leagueTeam.create({data: {league_id: league, team_id: t}});
});

after(async () => {
  await prisma.round.deleteMany({where: {leagueRounds: {some: {league_id: {in: [one, two, onlyFirst]}}}}});
  await prisma.league.deleteMany({where: {league_id: {in: [one, two, onlyFirst]}}});
  await prisma.team.deleteMany({where: {team_id: {in: Object.values(teams)}}});
  await prisma.player.deleteMany({where: {id: player}});
  await prisma.location.deleteMany({where: {location_id: {in: places}}});
  await prisma.$disconnect();
});

test("one place: played out once its Broj kola is played and every table closed; a Kolo beyond it opens the night again; an earlier night is never tonight's", async () => {
  const placeTonight = async () => (await myNightPlaces({id: player, player_role: "PLAYER"})).filter((p) => p.league_id === one && p.date === iso);
  // Kolo 1 played: between two Kolos every table is closed, and that isn't the end
  await table(one, tonight, teams.A, teams.B, 1);
  assert.equal((await tonightRow(one)).over, false);
  // Kolo 2 out and being played
  const kolo2 = await table(one, tonight, teams.A, teams.C, 2, {open: true});
  assert.equal((await tonightRow(one)).over, false);
  assert.deepEqual(await placeTonight(), []);
  // Kolo 2 played: the night is over, and A's place tonight comes with the places
  await close(kolo2.id);
  assert.equal((await tonightRow(one)).over, true);
  assert.ok((await tonightOverLeagues([one, two])).has(one));
  assert.deepEqual(await placeTonight(), [{league_id: one, date: iso, place: 1}]);
  // an extra Kolo 3 being played keeps the night going (DECISIONS 104)
  await table(one, tonight, teams.B, teams.C, 3, {open: true});
  assert.equal((await tonightRow(one)).over, false);
  assert.deepEqual(await placeTonight(), []);
  // last week's night is played and over by its date; one that passed without a Kolo, and a coming one, aren't
  const all = (await listLeagueNights(one))!;
  const overOn = (d: Date) => all.find((n) => n.date === d.toISOString().slice(0, 10))!.over;
  assert.deepEqual([overOn(lastWeek), overOn(twoWeeks), overOn(nextWeek)], [true, false, false]);
  // tonight's teams at the tables (Natjecanja · Uživo's "4 ekipe"): A, B, C and D (at a table with the bye), each counted
  // once over three Kolos, the bye not at all; only tonight's night has a count
  await table(one, tonight, teams.D, BYE_TEAM_ID, 3);
  assert.equal((await tonightRow(one)).teams, 4);
  const counted = (await listLeagueNights(one))!.filter((n) => n.date !== iso).map((n) => n.teams);
  assert.ok(counted.every((t) => t === null), "no count on other nights");
});

test("two places: over only once each has played the night's Broj kola", async () => {
  await table(two, tonight, teams.A, teams.B, 1, {slot: 1});
  await table(two, tonight, teams.C, teams.D, 1, {slot: 2});
  // Kartaš has played both Kola, Lanterna one
  await table(two, tonight, teams.B, teams.A, 2, {slot: 1});
  assert.equal((await tonightRow(two)).over, false);
  // a night at two places has no count of tonight's teams (its row names one place, the count would be both)
  assert.equal((await tonightRow(two)).teams, null);
  assert.ok(!(await tonightOverLeagues([two])).has(two));
  const second = await table(two, tonight, teams.D, teams.C, 2, {slot: 2, open: true});
  assert.equal((await tonightRow(two)).over, false);
  await close(second.id);
  assert.equal((await tonightRow(two)).over, true);
  assert.ok((await tonightOverLeagues([two])).has(two));
});

test("two places where one has nothing tonight (every team at the other): over once the place that plays has played its Broj kola; a team placed at the other, or a Skica there, keeps it open", async () => {
  const first = await table(onlyFirst, tonight, teams.A, teams.B, 1, {slot: 1, open: true});
  assert.equal((await tonightRow(onlyFirst)).over, false);
  await close(first.id);
  assert.equal((await tonightRow(onlyFirst)).over, true);
  assert.ok((await tonightOverLeagues([onlyFirst])).has(onlyFirst));
  // Podjela puts C at the second place, which hasn't published its Kolo yet: the night isn't over
  await prisma.leagueNightTeam.create({data: {league_id: onlyFirst, night: tonight, team_id: teams.C, slot: 2}});
  assert.equal((await tonightRow(onlyFirst)).over, false);
  assert.ok(!(await tonightOverLeagues([onlyFirst])).has(onlyFirst));
  // without the placement, a Skica at the second place keeps it open too
  await prisma.leagueNightTeam.deleteMany({where: {league_id: onlyFirst}});
  await prisma.round.create({
    data: {team1_id: teams.C, team2_id: teams.D, round_number: 1, table_number: 1, round_date: tonight, status: "DRAFT", location_slot: 2, leagueRounds: {create: {league_id: onlyFirst}}},
  });
  assert.equal((await tonightRow(onlyFirst)).over, false);
});
