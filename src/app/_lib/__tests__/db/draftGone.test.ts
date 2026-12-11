import assert from "node:assert/strict";
import {after, before, beforeEach, mock, test} from "node:test";
import {prisma} from "@/app/_lib/prisma";
import {BYE_TEAM_ID} from "@/app/_lib/bye";
import {lockArrivals, setArrivals, teamArrivalAction} from "@/app/_lib/service/league/arrival";
import {getDraftNight, publishNight} from "@/app/_lib/service/round/publication";
import {InvalidResultError} from "@/app/_lib/validation/validateResult";

// Skica on a night with Potvrda dolaska (DECISIONS 121): a team that Novo kolo paired and that took Tu smo back, pressed
// Odlazimo or was switched off in Novo kolo before Objavi is named in the Skica, and Objavi refuses an approved round
// that seats it and publishes nothing, as a tournament refuses a stale draft (DECISIONS 71); once the team is here
// again the Skica goes out. Objavi holds the arrivals' lock, so a button pressed while it runs counts. Only tonight's
// night asks, with a start time or without one (DECISIONS 146); the bye is no team that comes. The clock is 19:30 in
// Zagreb on 29.11.; the night starts at 20:00, Tu smo opens at 19:00. Run with `npm run test:db` on a throwaway
// database.

const tag = `dg${Date.now()}`;
const NIGHT = "2026-11-29";
const nightOf = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const leagues: number[] = [];
const teams: number[] = [];
let player = 0;
const viewer = () => ({id: player, player_role: "PLAYER"});

before(async () => {
  player = (await prisma.player.create({data: {username: `${tag}p`, email: `${tag}p@example.com`, password_hash: "x", player_role: "PLAYER", first_name: "P", last_name: tag}})).id;
  for (const name of ["Lav", "Orao", "Vuk", "Zec"]) {
    const team = await prisma.team.create({data: {team_name: `${tag} ${name}`, ...(name === "Lav" && {teamPlayers: {create: {player_id: player}}})}});
    teams.push(team.team_id);
  }
  // the bye's team row, as the app keeps it (team 0)
  await prisma.team.upsert({where: {team_id: BYE_TEAM_ID}, update: {}, create: {team_id: BYE_TEAM_ID, team_name: `${tag} Bye`}});
  // with a start time (Potvrda dolaska) and without one
  for (const start of ["20:00", null]) {
    const league = await prisma.league.create({data: {league_name: `${tag} liga ${start ?? "bez početka"}`, start_time: start, gathering_time: start && "19:00", rounds_per_night: 2}});
    leagues.push(league.league_id);
    await prisma.leagueNight.create({data: {league_id: league.league_id, night: nightOf(NIGHT)}});
    for (const team_id of teams) await prisma.leagueTeam.create({data: {league_id: league.league_id, team_id}});
  }
  mock.timers.enable({apis: ["Date"], now: new Date("2026-11-29T18:30:00.000Z")});
});

// every test starts with no rounds and the four teams here tonight
beforeEach(async () => {
  for (const league_id of leagues) {
    await prisma.round.deleteMany({where: {leagueRounds: {some: {league_id}}}});
    await prisma.leagueArrival.deleteMany({where: {league_id}});
  }
  for (const team_id of teams) await prisma.leagueArrival.create({data: {league_id: leagues[0], night: nightOf(NIGHT), team_id}});
});

after(async () => {
  mock.timers.reset();
  for (const league_id of leagues) {
    await prisma.round.deleteMany({where: {leagueRounds: {some: {league_id}}}});
    await prisma.leagueArrival.deleteMany({where: {league_id}});
    await prisma.league.delete({where: {league_id}});
  }
  await prisma.teamPlayer.deleteMany({where: {team_id: {in: teams}}});
  await prisma.team.deleteMany({where: {team_id: {in: teams}}});
  await prisma.player.deleteMany({where: {id: player}});
  await prisma.$disconnect();
});

// Novo kolo's Skica A of a night, approved: Lav–Orao and Vuk–Zec unless other pairs are given
async function approvedSkica(leagueId: number, night = NIGHT, pairs = [[teams[0], teams[1]], [teams[2], teams[3]]]) {
  for (let table = 0; table < pairs.length; table++) {
    const [a, b] = pairs[table];
    await prisma.round.create({
      data: {team1_id: a, team2_id: b, team1_wins: 0, team2_wins: 0, open: true, round_number: 1, table_number: table + 1, round_date: nightOf(night), status: "APPROVED", draft_order: 0, leagueRounds: {create: {league_id: leagueId}}},
    });
  }
}

const statuses = async (leagueId: number) => (await prisma.round.findMany({where: {leagueRounds: {some: {league_id: leagueId}}}, orderBy: {table_number: "asc"}})).map((r) => r.status);
const refusal = (name: string) => `Skica se ne može objaviti. Nakon što je skica složena, ${tag} ${name} više nije tu. Uredi stolove ili odbaci skicu pa složi kolo ponovo.`;

test("a team that took Tu smo back after Novo kolo paired it: the Skica names it, Objavi refuses and publishes nothing; here again, the Skica goes out", async () => {
  const leagueId = leagues[0];
  await approvedSkica(leagueId);
  assert.deepEqual((await getDraftNight(leagueId, NIGHT))!.gone, [], "everyone is here");

  // Ipak otkazujemo before the start, with no Kolo out: the confirmation is taken back
  await teamArrivalAction(leagueId, teams[0], viewer(), "leave");
  assert.deepEqual((await getDraftNight(leagueId, NIGHT))!.gone, [teams[0]]);
  await assert.rejects(publishNight(leagueId, NIGHT), (e: unknown) => {
    assert.ok(e instanceof InvalidResultError);
    assert.equal(e.message, refusal("Lav"));
    return true;
  });
  assert.deepEqual(await statuses(leagueId), ["APPROVED", "APPROVED"], "nothing went out");

  // Tu smo again: the Skica goes out as it was
  await teamArrivalAction(leagueId, teams[0], viewer(), "confirm");
  assert.deepEqual((await getDraftNight(leagueId, NIGHT))!.gone, []);
  await publishNight(leagueId, NIGHT);
  assert.deepEqual(await statuses(leagueId), ["PUBLISHED", "PUBLISHED"]);
});

test("a team the admin switched off in Novo kolo after the Skica was made holds Objavi too", async () => {
  const leagueId = leagues[0];
  await approvedSkica(leagueId);
  await setArrivals(leagueId, [teams[3]], false);
  assert.deepEqual((await getDraftNight(leagueId, NIGHT))!.gone, [teams[3]]);
  await assert.rejects(publishNight(leagueId, NIGHT), (e: unknown) => e instanceof Error && e.message === refusal("Zec"));
  assert.deepEqual(await statuses(leagueId), ["APPROVED", "APPROVED"]);
});

test("Objavi waits for a team's button that holds the arrivals' lock, and then refuses: the button isn't lost in between", async () => {
  const leagueId = leagues[0];
  await approvedSkica(leagueId);
  const key = {league_id_night_team_id: {league_id: leagueId, night: nightOf(NIGHT), team_id: teams[0]}};
  // Lav's Ipak otkazujemo, taken under the arrivals' lock as teamArrivalAction takes it, not committed yet
  let holding!: () => void;
  const held = new Promise<void>((done) => (holding = done));
  let release!: () => void;
  const released = new Promise<void>((done) => (release = done));
  const leaving = prisma.$transaction(
    async (tx) => {
      await lockArrivals(tx, leagueId);
      await tx.leagueArrival.delete({where: key});
      holding();
      await released;
    },
    {timeout: 15_000}
  );
  await held;
  // Objavi now: it must wait at the lock (a session waiting for an advisory lock), not publish from what it read before
  let settled = false;
  const publishing = publishNight(leagueId, NIGHT).finally(() => (settled = true));
  publishing.catch(() => {});
  const waiting = async () => Number((await prisma.$queryRaw<{n: bigint}[]>`SELECT count(*) AS n FROM pg_locks WHERE locktype = 'advisory' AND NOT granted AND database = (SELECT oid FROM pg_database WHERE datname = current_database())`)[0].n) > 0;
  for (let i = 0; i < 500 && !settled && !(await waiting()); i++) await new Promise((done) => setTimeout(done, 10));
  assert.equal(settled, false, "Objavi went through while the team's button held the arrivals' lock");
  release();
  await leaving;
  await assert.rejects(publishing, (e: unknown) => e instanceof Error && e.message === refusal("Lav"));
  assert.deepEqual(await statuses(leagueId), ["APPROVED", "APPROVED"]);
});

test("only tonight's night asks: a Skica left on another night of the league goes out though nobody came to it", async () => {
  const leagueId = leagues[0];
  await approvedSkica(leagueId, "2026-11-22");
  assert.deepEqual((await getDraftNight(leagueId, "2026-11-22"))!.gone, []);
  await publishNight(leagueId, "2026-11-22");
  assert.deepEqual(await statuses(leagueId), ["PUBLISHED", "PUBLISHED"]);
});

test("the bye is no team that comes: a Skica with Slobodna runda goes out", async () => {
  const leagueId = leagues[0];
  await approvedSkica(leagueId, NIGHT, [[teams[0], teams[1]], [teams[2], BYE_TEAM_ID]]);
  assert.deepEqual((await getDraftNight(leagueId, NIGHT))!.gone, []);
  await publishNight(leagueId, NIGHT);
  assert.deepEqual(await statuses(leagueId), ["PUBLISHED", "PUBLISHED"]);
});

// changed by DECISIONS 146: every league confirms arrivals, a night without a start time through the admin's Potvrdi
// dolazak (it used to let such a Skica out with nobody confirmed)
test("a night without a start time asks too: nobody confirmed holds Objavi; the admin's Potvrdi dolazak lets the Skica out", async () => {
  const leagueId = leagues[1];
  await approvedSkica(leagueId);
  assert.deepEqual((await getDraftNight(leagueId, NIGHT))!.gone, teams);
  const all = `${tag} Lav, ${tag} Orao, ${tag} Vuk i ${tag} Zec`;
  await assert.rejects(publishNight(leagueId, NIGHT), {
    message: `Skica se ne može objaviti. Nakon što je skica složena, ${all} više nisu tu. Uredi stolove ili odbaci skicu pa složi kolo ponovo.`,
  });
  assert.deepEqual(await statuses(leagueId), ["APPROVED", "APPROVED"]);
  await setArrivals(leagueId, teams, true);
  assert.deepEqual((await getDraftNight(leagueId, NIGHT))!.gone, []);
  await publishNight(leagueId, NIGHT);
  assert.deepEqual(await statuses(leagueId), ["PUBLISHED", "PUBLISHED"]);
});
