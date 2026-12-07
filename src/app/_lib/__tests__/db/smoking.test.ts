import assert from "node:assert/strict";
import {after, before, test} from "node:test";
import {prisma} from "@/app/_lib/prisma";
import {BYE_TEAM_ID} from "@/app/_lib/bye";
import {leagueNight} from "@/app/_lib/dates";
import {Team, TeamPair} from "@/app/_lib/matching/multipleRoundMatching";
import {seatRounds} from "@/app/_lib/matching/smokingTables";
import {smokingPlan, smokingSetup} from "@/app/_lib/service/round/smoking";
import {makeKoloDraft} from "@/app/_lib/service/tournament/kola";
import {updateTournament} from "@/app/_lib/service/tournament/tournaments";
import {TournamentRequest} from "@/app/_interfaces/tournament";
import {MATCH_THRESHOLD} from "@/app/_lib/game/scoring";
import {GAME_MINUTES_DEFAULT} from "@/app/_lib/gameTime";

// Smoking tables (DECISIONS 100, 101) against a real Postgres: the match with the most smokers gets the smoking table,
// and of matches with as many, a league remembers its own missed nights, never another league's. A tournament's
// Pušački stolovi are picked on Skica kola (DECISIONS 127): a change seats the waiting draft's matches again, and its
// Kolos are seated at them, counting only its own earlier Kolos. Run with
// `npm run test:db` on a throwaway database with the migrations applied (it adds its own league, tournaments, teams
// and players and removes them afterwards).

const tag = `sm${Date.now()}`;
const tonight = leagueNight();
const lastWeek = new Date(tonight.getTime() - 7 * 86_400_000);
let leagueId = 0;
// another league the same teams play in
let otherLeagueId = 0;
let locationId = 0;
const tournaments: number[] = [];
const players: number[] = [];
// A has two smokers, C and E one each; B, D, F and G none
const SMOKERS: Record<string, number> = {A: 2, B: 0, C: 1, D: 0, E: 1, F: 0, G: 0};
const id: Record<string, number> = {};
const nameOf = (teamId: number) => Object.keys(id).find((k) => id[k] === teamId) ?? String(teamId);

before(async () => {
  // a tournament of five teams has a bye: its team, as in the app's database
  await prisma.team.upsert({where: {team_id: BYE_TEAM_ID}, update: {}, create: {team_id: BYE_TEAM_ID, team_name: `${tag} Bye`}});
  locationId = (await prisma.location.create({data: {name: `${tag} Kartaš`}})).location_id;
  leagueId = (await prisma.league.create({data: {league_name: `${tag} liga`, location_id: locationId}})).league_id;
  otherLeagueId = (await prisma.league.create({data: {league_name: `${tag} druga liga`, location_id: locationId}})).league_id;
  for (const [name, smokers] of Object.entries(SMOKERS)) {
    const team = await prisma.team.create({data: {team_name: `${tag} ${name}`}});
    id[name] = team.team_id;
    await prisma.leagueTeam.create({data: {league_id: leagueId, team_id: team.team_id}});
    // two players a team, the first `smokers` of them smoke
    for (let i = 0; i < 2; i++) {
      const p = await prisma.player.create({
        data: {first_name: tag, last_name: `${name}${i}`, username: `${tag}${name}${i}`.toLowerCase(), password_hash: "x", email: `${tag}${name}${i}@test.local`.toLowerCase(), player_role: "PLAYER", smoker: i < smokers},
      });
      players.push(p.id);
      await prisma.teamPlayer.create({data: {team_id: team.team_id, player_id: p.id}});
    }
  }
});

after(async () => {
  const where = {OR: [{leagueRounds: {some: {league_id: {in: [leagueId, otherLeagueId]}}}}, {tournamentRounds: {some: {tournament_id: {in: tournaments}}}}]};
  const ids = (await prisma.round.findMany({where, select: {id: true}})).map((r) => r.id);
  await prisma.match.deleteMany({where: {round_id: {in: ids}}});
  await prisma.round.deleteMany({where: {id: {in: ids}}});
  await prisma.tournament.deleteMany({where: {tournament_id: {in: tournaments}}});
  await prisma.league.deleteMany({where: {league_id: {in: [leagueId, otherLeagueId]}}});
  await prisma.team.deleteMany({where: {team_id: {in: Object.values(id)}}});
  await prisma.player.deleteMany({where: {id: {in: players}}});
  await prisma.location.delete({where: {location_id: locationId}});
  await prisma.$disconnect();
});

// a table as it was seated: its teams' smokers then, and whether it is a smoking table
const seatedTable = (a: string, b: string, table: number, smoking: boolean) => ({
  team1_id: id[a],
  team2_id: id[b],
  table_number: table,
  smoking_table: smoking,
  team1_smokers: SMOKERS[a],
  team2_smokers: SMOKERS[b],
});

test("a league remembers its own missed nights, not another league's; more smokers still come first", async () => {
  const leagueRound = (league: number, date: Date, roundNumber: number, table: ReturnType<typeof seatedTable>) =>
    prisma.round.create({data: {...table, round_number: roundNumber, round_date: date, status: "PUBLISHED", published_at: date, leagueRounds: {create: {league_id: league}}}});
  // last week in this league C (one smoker) sat at an ordinary table while A had the smoking table: C missed that night.
  // B had a smoker at that smoking table, who has left the team since: B keeps its turn in the league's record
  await leagueRound(leagueId, lastWeek, 6, {...seatedTable("A", "B", 1, true), team2_smokers: 1});
  await leagueRound(leagueId, lastWeek, 6, seatedTable("C", "D", 2, false));
  // G had a smoker last week, who has left the team since: it keeps its missed night in the league's record
  await leagueRound(leagueId, lastWeek, 6, {...seatedTable("G", "F", 3, false), team1_smokers: 1});
  // last week in the other league E (one smoker) missed a night too: that doesn't count here
  await leagueRound(otherLeagueId, lastWeek, 3, seatedTable("G", "B", 1, true));
  await leagueRound(otherLeagueId, lastWeek, 3, seatedTable("E", "F", 2, false));
  // tonight's Kolo 7 here: A already sat at the smoking table
  await leagueRound(leagueId, tonight, 7, seatedTable("A", "D", 1, true));
  await leagueRound(leagueId, tonight, 7, seatedTable("C", "B", 2, false));
  await leagueRound(leagueId, tonight, 7, seatedTable("E", "F", 3, false));

  const smokers = new Map(Object.entries(SMOKERS).filter(([, n]) => n > 0).map(([k, n]) => [id[k], n]));
  const setup = await smokingSetup(leagueId, [1, 2], smokers);
  assert.deepEqual(setup.records.get(id.A), {turns: 2, tonight: 1, missedNights: 0});
  assert.deepEqual(setup.records.get(id.C), {turns: 0, tonight: 0, missedNights: 1});
  // E has nothing in this league: the other league's night isn't counted
  assert.equal(setup.records.get(id.E), undefined);

  const team = (k: string): Team => ({id: id[k], name: k, score: 0, point_difference: 0, played_against: []});
  const pairs: TeamPair[] = [
    {teamOne: team("E"), teamTwo: team("F")},
    {teamOne: team("C"), teamTwo: team("D")},
    {teamOne: team("A"), teamTwo: team("B")},
  ];
  const [seated] = seatRounds([pairs], setup);
  assert.deepEqual(
    seated.map((p) => [nameOf(p.teamOne.id), nameOf(p.teamTwo.id), p.table, p.smoking]),
    [
      // two smokers come first, though A sat at the smoking table earlier tonight
      ["A", "B", 1, true],
      // C and E have one smoker each: C missed a night of this league, E only one of the other league
      ["C", "D", 2, true],
      ["E", "F", 3, false],
    ]
  );

  // Pušački raspored: tonight, and the record in this league; B and G show though they have no smoker now
  const plan = await smokingPlan(leagueId);
  assert.deepEqual(
    plan.teams.map((t) => [nameOf(t.id), t.smokers, t.tonight, t.smokingRounds, t.rounds, t.missedNights]),
    [
      ["A", 2, [true], 2, 2, 0],
      ["C", 1, [false], 0, 2, 1],
      ["E", 1, [false], 0, 1, 0],
      ["B", 0, [false], 1, 2, 0],
      ["G", 0, [null], 0, 1, 1],
    ]
  );
});

const today = () => new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);

async function tournament(teams: string[], data: {smoking_tables: number[]; started?: boolean}): Promise<number> {
  const t = await prisma.tournament.create({
    data: {
      tournament_name: `${tag} turnir`,
      date: today(),
      rounds: 3,
      matches_per_round: 1,
      registrations_open: false,
      smoking_tables: data.smoking_tables,
      ...(data.started && {started_at: new Date()}),
    },
  });
  tournaments.push(t.tournament_id);
  for (const k of teams) await prisma.tournamentTeam.create({data: {tournament_id: t.tournament_id, team_id: id[k]}});
  return t.tournament_id;
}

const draftOf = (tournamentId: number) =>
  prisma.round.findMany({
    where: {tournamentRounds: {some: {tournament_id: tournamentId}}, status: "DRAFT"},
    select: {team1_id: true, team2_id: true, table_number: true, smoking_table: true, team1_smokers: true, team2_smokers: true},
    orderBy: {table_number: "asc"},
  });

// A waiting Kolo 1 draft made by hand, so the test doesn't hang on the draw: A-B at Stol 1 (two smokers), C-D at Stol 2
// (one), E with the bye at Stol 3, none a smoking table, each team's smokers as seated
async function handDraft(tournamentId: number) {
  const seat = async (a: number, b: number, table: number) =>
    prisma.round.create({
      data: {
        round_number: 1,
        round_date: today(),
        team1_id: a,
        team2_id: b,
        table_number: table,
        team1_smokers: SMOKERS[nameOf(a)] ?? 0,
        team2_smokers: SMOKERS[nameOf(b)] ?? 0,
        status: "DRAFT",
        matches_per_round: 1,
        tournamentRounds: {create: {tournament_id: tournamentId}},
      },
    });
  await seat(id.A, id.B, 1);
  await seat(id.C, id.D, 2);
  await seat(id.E, BYE_TEAM_ID, 3);
}

// a draft's tables: "A-B@1*" is A and B at Stol 1, a smoking table (the bye by its id)
const seatsOf = async (tournamentId: number) =>
  (await draftOf(tournamentId)).map((r) => `${nameOf(r.team1_id)}-${nameOf(r.team2_id)}@${r.table_number}${r.smoking_table ? "*" : ""}`);

test("Skica kola's Pušački stolovi seat the waiting draft again with the same matches, and the tournament keeps them for its next Kolos", async () => {
  // DECISIONS 127: the smoking tables are picked on Skica kola, not in the tournament's form
  const t = await tournament(["A", "B", "C", "D", "E"], {smoking_tables: []});
  await handDraft(t);
  const bye = `E-${BYE_TEAM_ID}@3`;

  // Pušački stolovi on, Stol 2: A-B (two smokers) moves to Stol 2, C-D takes Stol 1, the bye stays last
  await makeKoloDraft(t, {smokingTables: [2]});
  assert.deepEqual(await seatsOf(t), ["C-D@1", "A-B@2*", bye]);
  // each team's smokers are kept with the table
  for (const r of await draftOf(t)) assert.deepEqual([r.team1_smokers, r.team2_smokers], [SMOKERS[nameOf(r.team1_id)] ?? 0, SMOKERS[nameOf(r.team2_id)] ?? 0]);
  assert.deepEqual((await prisma.tournament.findUniqueOrThrow({where: {tournament_id: t}})).smoking_tables, [2]);

  // Stol 1 instead: A-B moves back; switched off: no smoking table, the same matches in their order
  await makeKoloDraft(t, {smokingTables: [1]});
  assert.deepEqual(await seatsOf(t), ["A-B@1*", "C-D@2", bye]);
  await makeKoloDraft(t, {smokingTables: []});
  assert.deepEqual(await seatsOf(t), ["A-B@1", "C-D@2", bye]);
  assert.deepEqual((await prisma.tournament.findUniqueOrThrow({where: {tournament_id: t}})).smoking_tables, []);

  // Podaci · Spremi promjene no longer touches them: the draft and the tables the tournament keeps stay
  await makeKoloDraft(t, {smokingTables: [1]});
  const request: TournamentRequest = {
    name: `${tag} turnir`,
    date: today().toISOString().slice(0, 10),
    gathering_time: null,
    start_time: null,
    location_id: null,
    rounds: 3,
    matches_per_round: 1,
    declarations: true,
    score_threshold: MATCH_THRESHOLD,
    match_end: "S_OVIM_DOSTA",
    max_teams: null,
    entry_fee: 0,
    rules_url: null,
    prizes: [],
    game_minutes: GAME_MINUTES_DEFAULT,
    auto_publish: false,
    open_signups: false,
    hide_entries: false,
    organizer_phone: null,
  };
  await updateTournament(t, request);
  assert.deepEqual((await prisma.tournament.findUniqueOrThrow({where: {tournament_id: t}})).smoking_tables, [1]);
  assert.deepEqual((await draftOf(t)).map((r) => r.smoking_table), [true, false, false]);

  // Složi ponovo (and every Kolo made by itself) takes the tables the tournament keeps: a new draw, and Stol 1, the
  // only smoking table, goes to a match with the most smokers at any real table; the bye last, never a smoking table
  await makeKoloDraft(t, {redo: true});
  const redrawn = await draftOf(t);
  const smokersAt = (r: (typeof redrawn)[number]) => r.team1_smokers + r.team2_smokers;
  const real = redrawn.filter((r) => r.team1_id !== BYE_TEAM_ID && r.team2_id !== BYE_TEAM_ID);
  assert.deepEqual(redrawn.map((r) => [r.table_number, r.smoking_table]), [[1, true], [2, false], [3, false]]);
  assert.ok([redrawn[2].team1_id, redrawn[2].team2_id].includes(BYE_TEAM_ID), "the bye sits at the last table");
  assert.equal(smokersAt(redrawn[0]), Math.max(...real.map(smokersAt)));
});

test("in a later Kolo, of matches with as many smokers the team that sat at the smoking table fewer times goes first", async () => {
  // C and E have one smoker each, the other four none (A, with two, stays out, so no match has more than one)
  const t = await tournament(["B", "C", "D", "E", "F", "G"], {smoking_tables: [1], started: true});
  const kolo = async (number: number, table: ReturnType<typeof seatedTable>) =>
    prisma.round.create({
      data: {
        ...table,
        round_number: number,
        round_date: today(),
        status: "PUBLISHED",
        published_at: new Date(),
        matches_per_round: 1,
        open: false,
        // the first team wins
        team1_wins: 1,
        team2_wins: 0,
        tournamentRounds: {create: {tournament_id: t}},
      },
    });
  // Kolo 1 and 2, played: C won both and sat at the smoking table in Kolo 2; E never did. C and E have met, so Kolo 3
  // can't put them at one table.
  await kolo(1, seatedTable("B", "G", 1, true));
  await kolo(1, seatedTable("C", "E", 2, false));
  await kolo(1, seatedTable("D", "F", 3, false));
  await kolo(2, seatedTable("C", "B", 1, true));
  await kolo(2, seatedTable("E", "D", 2, false));
  await kolo(2, seatedTable("G", "F", 3, false));

  await makeKoloDraft(t);
  const draft = await draftOf(t);
  const tableOf = (k: string) => draft.find((r) => r.team1_id === id[k] || r.team2_id === id[k])!;
  // Kolo 3 pairs C-F (C leads, so this is the pairing's first table), B-E and D-G: C's and E's matches have one smoker
  // each, and C already had a turn in this tournament, so E's match gets the smoking Stol 1 (without the turns, C's
  // match would keep it)
  assert.deepEqual(
    draft.map((r) => [[nameOf(r.team1_id), nameOf(r.team2_id)].sort().join("-"), r.table_number, r.smoking_table]),
    [
      ["B-E", 1, true],
      ["C-F", 2, false],
      ["D-G", 3, false],
    ]
  );
  assert.equal(tableOf("E").smoking_table, true);
});
