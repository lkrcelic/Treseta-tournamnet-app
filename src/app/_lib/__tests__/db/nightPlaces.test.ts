import assert from "node:assert/strict";
import {after, before, test} from "node:test";
import {BYE_TEAM_ID} from "@/app/_lib/bye";
import {prisma} from "@/app/_lib/prisma";
import {leagueNight} from "@/app/_lib/dates";
import {getLeagueStandingsByDate} from "@/app/_lib/service/league/getStandingsByDate";
import {myNightPlaces} from "@/app/_lib/service/league/nightPlaces";
import {listPlayers} from "@/app/_lib/service/players/directory";
import {addPlayerToTeam} from "@/app/_lib/service/team/addPlayer";

// Natjecanja · Završeno (the user, 29.11.; DECISIONS 114): a player's place on each past league night they played, as
// that night's Dnevni poredak ranks their team; and Igrači for a signed-in player (GET /api/players): the active
// players to read, without what only an admin sees. Run with `npm run test:db` and DATABASE_URL on a throwaway
// database with the migrations applied.
//
// Four weeks ago, one place: Kolo 1 B beat A, D beat C; Kolo 2 B beat D, A beat C (B 1st; A and D level, A first by
//   name; C 4th; A's bye in Kolo 3 doesn't change that). M sat in for B in Kolo 1 and for D in both Kolos.
// Three weeks ago, two places: A beat B at the first, C beat D at the second (C 1st there, 2nd of the whole night);
//   A's Kolo 2 there, against D, was left open.
// Two weeks ago A beat C, with O in C's lineup; team "0" came and got no table (in Dnevni poredak with zeros, ahead of
//   C by name: C 3rd). Then L joined A through the app (its finished tables keep A alone as their lineup).
// Last week A beat B, S sitting in for B; C didn't play; a draft C–B is no game. Tonight C is at a table (Uživo's).

const tag = `np${Date.now()}`;
const tonight = leagueNight();
const daysBefore = (n: number) => new Date(tonight.getTime() - n * 24 * 60 * 60 * 1000);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const [fourWeeks, threeWeeks, twoWeeks, lastWeek] = [daysBefore(28), daysBefore(21), daysBefore(14), daysBefore(7)];
let leagueId = 0;
let cameTeam = 0;
const places: number[] = [];
const players: Record<"A" | "B" | "C" | "D" | "S" | "L" | "O" | "M" | "X", number> = {A: 0, B: 0, C: 0, D: 0, S: 0, L: 0, O: 0, M: 0, X: 0};
const teams: Record<"A" | "B" | "C" | "D", number> = {A: 0, B: 0, C: 0, D: 0};
type T = keyof typeof teams;

const table = (night: Date, won: T, lost: T, o: {status?: "PUBLISHED" | "DRAFT"; slot?: 1 | 2; kolo?: number; stol?: number; open?: boolean} = {}) =>
  prisma.round.create({
    data: {
      team1_id: teams[won],
      team2_id: teams[lost],
      team1_wins: o.open ? 0 : 2,
      team2_wins: 0,
      open: o.open ?? false,
      round_number: o.kolo ?? 1,
      table_number: o.stol ?? 1,
      round_date: night,
      status: o.status ?? "PUBLISHED",
      published_at: (o.status ?? "PUBLISHED") === "PUBLISHED" ? new Date() : null,
      location_slot: o.slot ?? null,
      leagueRounds: {create: {league_id: leagueId}},
    },
  });
const lineup = (round: {id: number}, team: T, who: (keyof typeof players)[]) =>
  prisma.roundPlayer.createMany({data: who.map((p) => ({round_id: round.id, team_id: teams[team], player_id: players[p]}))});

before(async () => {
  for (const name of ["Kartaš", "Lanterna"]) places.push((await prisma.location.create({data: {name: `${tag} ${name}`}})).location_id);
  leagueId = (await prisma.league.create({data: {league_name: `${tag} liga`, location_id: places[0]}})).league_id;
  await prisma.leagueNight.create({data: {league_id: leagueId, night: threeWeeks, second_location_id: places[1]}});
  for (const name of Object.keys(players) as (keyof typeof players)[]) {
    players[name] = (
      await prisma.player.create({data: {username: `${tag}${name}`.toLowerCase(), email: `${tag}${name}@example.com`, password_hash: "x", player_role: "PLAYER", first_name: name, last_name: tag, phone: "+385 91 000 0000"}})
    ).id;
    if (!(name in teams)) continue;
    const t = name as T;
    teams[t] = (await prisma.team.create({data: {team_name: `${tag} ${t}`, teamPlayers: {create: {player_id: players[t]}}}})).team_id;
    await prisma.leagueTeam.create({data: {league_id: leagueId, team_id: teams[t]}});
  }

  const k1ba = await table(fourWeeks, "B", "A");
  const k1dc = await table(fourWeeks, "D", "C", {stol: 2});
  const k2bd = await table(fourWeeks, "B", "D", {kolo: 2});
  await table(fourWeeks, "A", "C", {kolo: 2, stol: 2});
  await lineup(k1ba, "B", ["B", "M"]);
  await lineup(k1dc, "D", ["D", "M"]);
  await lineup(k2bd, "D", ["D", "M"]);
  // A's Slobodna runda in Kolo 3: a bye table never gets a lineup, so it mustn't make L one of A's players that night
  await prisma.team.upsert({where: {team_id: BYE_TEAM_ID}, update: {}, create: {team_id: BYE_TEAM_ID, team_name: `${tag} Bye`}});
  await prisma.round.create({
    data: {team1_id: teams.A, team2_id: BYE_TEAM_ID, team1_wins: 2, team2_wins: 0, open: false, round_number: 3, table_number: 1, round_date: fourWeeks, status: "PUBLISHED", published_at: new Date(), leagueRounds: {create: {league_id: leagueId}}},
  });

  await table(threeWeeks, "A", "B", {slot: 1});
  await table(threeWeeks, "C", "D", {slot: 2});
  // A's Kolo 2 that night was left open at 08:00: never played, it gets no lineup when L joins
  await table(threeWeeks, "A", "D", {slot: 1, kolo: 2, open: true});

  const twoWeeksAC = await table(twoWeeks, "A", "C");
  await lineup(twoWeeksAC, "C", ["C", "O"]);
  cameTeam = (await prisma.team.create({data: {team_name: `${tag} 0`}})).team_id;
  await prisma.leagueTeam.create({data: {league_id: leagueId, team_id: cameTeam}});
  await prisma.leagueArrival.create({data: {league_id: leagueId, night: twoWeeks, team_id: cameTeam, arrived_at: twoWeeks, by_admin: true}});

  await addPlayerToTeam(teams.A, players.L);

  const lastWeekAB = await table(lastWeek, "A", "B");
  await lineup(lastWeekAB, "B", ["B", "S"]);
  await table(lastWeek, "C", "B", {status: "DRAFT", stol: 2});
  // tonight's table is still being played: the night is Uživo's (played out, it would come with the places:
  // tonightOver.test.ts)
  await table(tonight, "C", "B", {open: true});
  // X's account is off: not in Igrači
  await prisma.player.update({where: {id: players.X}, data: {active: false}});
});

after(async () => {
  await prisma.round.deleteMany({where: {leagueRounds: {some: {league_id: leagueId}}}});
  await prisma.leagueArrival.deleteMany({where: {league_id: leagueId}});
  await prisma.league.delete({where: {league_id: leagueId}});
  await prisma.team.deleteMany({where: {team_id: {in: [...Object.values(teams), cameTeam]}}});
  await prisma.player.deleteMany({where: {id: {in: Object.values(players)}}});
  await prisma.location.deleteMany({where: {location_id: {in: places}}});
  await prisma.$disconnect();
});

const viewer = (name: keyof typeof players) => ({id: players[name], player_role: "PLAYER"});
const placesOf = async (name: keyof typeof players) => (await myNightPlaces(viewer(name))).filter((r) => r.league_id === leagueId).map((r) => [r.date, r.place]);

test("a past night the team played gives its place that night, newest first; a night at two places is ranked whole; a draft and tonight give none", async () => {
  assert.deepEqual(await placesOf("A"), [
    [iso(lastWeek), 1],
    [iso(twoWeeks), 1],
    [iso(threeWeeks), 1],
    [iso(fourWeeks), 2],
  ]);
  assert.deepEqual(await placesOf("B"), [
    [iso(lastWeek), 2],
    [iso(threeWeeks), 3],
    [iso(fourWeeks), 1],
  ]);
  // C won at its place three weeks ago, and is 2nd of the night; it didn't play last week
  assert.deepEqual(await placesOf("C"), [
    [iso(twoWeeks), 3],
    [iso(threeWeeks), 2],
    [iso(fourWeeks), 4],
  ]);
  assert.deepEqual(await placesOf("D"), [
    [iso(threeWeeks), 4],
    [iso(fourWeeks), 3],
  ]);
  assert.deepEqual(await placesOf("X"), []);
});

test("a team that came and got no table is in the night's table with zeros, as Dnevni poredak has it, and moves the others' places", async () => {
  const night = await getLeagueStandingsByDate(leagueId, iso(twoWeeks));
  assert.deepEqual(
    night.map((r) => Number(r.team_id)),
    [teams.A, cameTeam, teams.C]
  );
  // C lost and is 3rd, behind the team that came (level at nothing, before it by name)
  assert.deepEqual((await placesOf("C"))[0], [iso(twoWeeks), 3]);
});

test("the nights are those the player sat at: a substitute gets the team they sat in for, one who joined later not the nights before, one who left the nights they played", async () => {
  assert.deepEqual(await placesOf("S"), [[iso(lastWeek), 2]]);
  // L joined A after two weeks ago (through the app, which keeps A's earlier finished tables to A alone; a table left
  // open and a bye table get no lineup and don't count): last week only
  assert.deepEqual(await placesOf("L"), [[iso(lastWeek), 1]]);
  assert.deepEqual(await placesOf("O"), [[iso(twoWeeks), 3]]);
});

test("a player who sat in for two teams on one night gets the place of the one they sat in for more tables", async () => {
  // M: one table for B (1st), two for D (3rd)
  assert.deepEqual(await placesOf("M"), [[iso(fourWeeks), 3]]);
});

test("Igrači for a player: the active players with their teams, and only the fields a row carries", async () => {
  const rows = (await listPlayers(viewer("A"))).filter((p) => p.username.startsWith(tag.toLowerCase()));
  assert.deepEqual(
    rows.map((p) => [p.name, p.teams.map((t) => t.team_name)]),
    [
      [`A ${tag}`, [`${tag} A`]],
      [`B ${tag}`, [`${tag} B`]],
      [`C ${tag}`, [`${tag} C`]],
      [`D ${tag}`, [`${tag} D`]],
      [`L ${tag}`, [`${tag} A`]],
      [`M ${tag}`, []],
      [`O ${tag}`, []],
      [`S ${tag}`, []],
    ]
  );
  // no email, phone, birth date, smoker, role or account date
  for (const p of rows) assert.deepEqual(Object.keys(p).sort(), ["active", "first_name", "id", "last_name", "name", "photo_url", "rating", "teams", "username"]);
});
