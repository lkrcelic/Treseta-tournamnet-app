import assert from "node:assert/strict";
import {after, before, test} from "node:test";
import {prisma} from "@/app/_lib/prisma";
import {BYE_TEAM_ID} from "@/app/_lib/bye";
import {MATCH_THRESHOLD} from "@/app/_lib/game/scoring";
import {RATINGS_FROM, replayRatings} from "@/app/_lib/service/admin/recalc";
import {addPlayerToTeam, removePlayerFromTeam} from "@/app/_lib/service/team/addPlayer";

// #125: adding a player to a team and taking one out (Ekipa · Dodaj / Ukloni, Izađi iz ekipe) moves nobody's rating.
// Before the roster changes, freezeRosterLineups saves today's roster as the lineup of every finished rated round the
// team played without one, so the next replay rates those rounds with the same players. Open, bye and pre-RATINGS_FROM
// rounds get no lineup. Run with `npm run test:db` on a throwaway database with the migrations applied.

const tag = `rf${Date.now()}`;
let leagueId = 0;
const teams: number[] = []; // A: three players, B: two
const players: number[] = [];
const roster: number[][] = [];
const rounds: Record<"unpicked" | "picked" | "open" | "bye" | "early", number> = {unpicked: 0, picked: 0, open: 0, bye: 0, early: 0};

async function player(name: string): Promise<number> {
  const p = await prisma.player.create({
    data: {username: `${tag}${name}`.toLowerCase(), email: `${tag}${name}@example.com`.toLowerCase(), password_hash: "x", player_role: "PLAYER", first_name: name, last_name: tag},
  });
  players.push(p.id);
  return p.id;
}

// a published league table; closed ones carry both matches and the result, as a played table does. The scores are
// only final totals (no hands): the test compares ratings before and after a roster change, not their values
async function table(date: string, team1: number, team2: number, {open = false, score = [MATCH_THRESHOLD, 20]} = {}): Promise<number> {
  const round = await prisma.round.create({
    data: {
      round_number: 1,
      round_date: new Date(`${date}T00:00:00Z`),
      team1_id: team1,
      team2_id: team2,
      status: "PUBLISHED",
      published_at: new Date(),
      open,
      team1_wins: open ? 0 : score[0] > score[1] ? 2 : 0,
      team2_wins: open ? 0 : score[0] > score[1] ? 0 : 2,
      leagueRounds: {create: {league_id: leagueId}},
    },
  });
  if (!open) {
    for (let i = 0; i < 2; i++) {
      await prisma.match.create({data: {round_id: round.id, player_pair1_score: score[0], player_pair2_score: score[1], score_threshold: MATCH_THRESHOLD}});
    }
  }
  return round.id;
}

const replay = () => prisma.$transaction((tx) => replayRatings(tx), {timeout: 60000});

type Snapshot = {ratings: unknown[]; history: unknown[]};
async function snapshot(ids: number[]): Promise<Snapshot> {
  const ratings = await prisma.player.findMany({where: {id: {in: ids}}, select: {id: true, rating: true, rating_deviation: true, volatility: true}, orderBy: {id: "asc"}});
  const history = await prisma.playerRatingHistory.findMany({where: {player_id: {in: ids}}, orderBy: [{player_id: "asc"}, {night: "asc"}]});
  return {ratings, history};
}

const lineupOf = async (roundId: number) =>
  (await prisma.roundPlayer.findMany({where: {round_id: roundId}, select: {team_id: true, player_id: true}, orderBy: [{team_id: "asc"}, {player_id: "asc"}]}))
    .map((r) => [r.team_id, r.player_id]);

before(async () => {
  leagueId = (await prisma.league.create({data: {league_name: `${tag} liga`}})).league_id;
  await prisma.team.upsert({where: {team_id: BYE_TEAM_ID}, update: {}, create: {team_id: BYE_TEAM_ID, team_name: `${tag} Bye`}});
  for (const [name, size] of [["A", 3], ["B", 2]] as const) {
    const ids: number[] = [];
    for (let i = 1; i <= size; i++) ids.push(await player(`${name}${i}`));
    const team = await prisma.team.create({data: {team_name: `${tag} ${name}`, teamPlayers: {create: ids.map((player_id) => ({player_id}))}}});
    await prisma.leagueTeam.create({data: {league_id: leagueId, team_id: team.team_id}});
    teams.push(team.team_id);
    roster.push(ids);
  }
  const [A, B] = teams;
  // an older table played before Tko igra: no lineup, rated with today's rosters (all three of A)
  rounds.unpicked = await table("2026-11-05", A, B);
  // a table with its lineup picked: A1 and A2 against B
  rounds.picked = await table("2026-11-12", B, A, {score: [20, MATCH_THRESHOLD]});
  await prisma.roundPlayer.createMany({
    data: [
      ...roster[0].slice(0, 2).map((player_id) => ({round_id: rounds.picked, player_id, team_id: A})),
      ...roster[1].map((player_id) => ({round_id: rounds.picked, player_id, team_id: B})),
    ],
  });
  rounds.open = await table("2026-11-19", A, B, {open: true});
  rounds.bye = await table("2026-11-12", A, BYE_TEAM_ID);
  // the day before ratings began (Treseta: 1 Aug 2025, Bela: 7 Oct 2025)
  rounds.early = await table(new Date(RATINGS_FROM.getTime() - 86_400_000).toISOString().slice(0, 10), A, B);
});

after(async () => {
  await prisma.round.deleteMany({where: {id: {in: Object.values(rounds)}}});
  await replay();
  await prisma.league.delete({where: {league_id: leagueId}});
  await prisma.team.deleteMany({where: {team_id: {in: teams}}});
  await prisma.player.deleteMany({where: {id: {in: players}}});
  await prisma.$disconnect();
});

test("adding a player to a team and taking one out leaves every rating and its history as it was", async () => {
  const [A, B] = teams;
  const [a1, a2, a3] = roster[0];
  const [b1, b2] = roster[1];
  await replay();
  const original = players.slice();
  const rated = await snapshot(original);
  // A3 played the table without a lineup, so they have a rating to keep
  assert.ok((rated.history as {player_id: number}[]).some((h) => h.player_id === a3), "A3 was rated for the unpicked table");

  // a newcomer joins B
  const newB = await player("newB");
  await addPlayerToTeam(B, newB);
  assert.deepEqual(await lineupOf(rounds.unpicked), [[B, b1], [B, b2]], "B's roster of before is the unpicked table's lineup");
  await replay();
  assert.deepEqual(await snapshot(original), rated, "nobody's rating moved when B got a new player");

  // A3 leaves A, and a newcomer joins A
  assert.equal(await removePlayerFromTeam(A, a3), true);
  const newA = await player("newA");
  await addPlayerToTeam(A, newA);
  await replay();
  assert.deepEqual(await snapshot(original), rated, "nobody's rating moved when A lost a player and got a new one");

  // the newcomers have no history and keep the starting rating
  assert.equal(await prisma.playerRatingHistory.count({where: {player_id: {in: [newA, newB]}}}), 0);
  assert.deepEqual((await prisma.player.findMany({where: {id: {in: [newA, newB]}}, select: {rating: true}})).map((p) => p.rating), [1500, 1500]);

  // only the unpicked table got a lineup: the whole roster each team had before it changed
  assert.deepEqual(await lineupOf(rounds.unpicked), [[A, a1], [A, a2], [A, a3], [B, b1], [B, b2]].sort((x, y) => x[0] - y[0] || x[1] - y[1]));
  assert.deepEqual(await lineupOf(rounds.picked), [[A, a1], [A, a2], [B, b1], [B, b2]].sort((x, y) => x[0] - y[0] || x[1] - y[1]), "a picked lineup stays as it was");
  assert.deepEqual(await lineupOf(rounds.open), [], "a table not played yet is picked at the table, not frozen");
  assert.deepEqual(await lineupOf(rounds.bye), [], "a bye isn't rated, so it gets no lineup");
  assert.deepEqual(await lineupOf(rounds.early), [], "a table from before ratings began isn't rated, so it gets no lineup");
});
