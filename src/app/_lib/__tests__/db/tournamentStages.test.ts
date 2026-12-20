import assert from "node:assert/strict";
import {after, before, describe, test} from "node:test";
import {prisma} from "@/app/_lib/prisma";
import {leagueDateString} from "@/app/_lib/dates";
import {BYE_TEAM_ID, isByeTeam} from "@/app/_lib/bye";
import {createTournament, getAdminTournament, getTournamentDetail, getTournamentResults, STAGED_ROUNDS_LOCKED, updateTournament} from "@/app/_lib/service/tournament/tournaments";
import {addKolo, afterTableClosed, deleteKolo, ensureNextKoloDraft, makeKoloDraft, publishKolo, setRepechage, STAGED_DELETE_LAST, STAGED_ROUNDS_FIXED, StaleDraftError} from "@/app/_lib/service/tournament/kola";
import {adminAddTeam} from "@/app/_lib/service/tournament/entries";
import {adminSetActive, arrivalAction, excludeTeam, restoreTeam, STAGED_NO_JOINING, STAGED_NO_LEAVING, STAGED_PLAYOFF_STARTED} from "@/app/_lib/service/tournament/day";
import {REPECHAGE_NOT_DROPPED} from "@/app/_lib/service/tournament/stages";
import {loadSnapshot} from "@/app/_lib/service/tournament/load";
import {answerAttendance, setTableOutcome, skipDueTables} from "@/app/_lib/service/tournament/attendance";
import {addCompetitionTable, editTablePair, PLAYOFF_PAIRS_FIXED} from "@/app/_lib/service/admin/tables";
import {deleteHand, updateHand} from "@/app/_lib/service/admin/hands";
import {createOngoingMatch} from "@/app/_lib/service/ongoingMatch/create";
import {finishOngoingMatch} from "@/app/_lib/service/match/finishOngoingMatch";
import {TournamentRequest, TournamentResults} from "@/app/_interfaces/tournament";
import {MATCH_THRESHOLD} from "@/app/_lib/game/scoring";
import {GAME_MINUTES_DEFAULT} from "@/app/_lib/gameTime";
import {NO_SHOW_SCORE} from "@/app/_lib/tournamentDay";

// Švicarac + playoff played through the services against a real Postgres (DECISIONS 168; the rules in
// FORMAT_TURNIRA_PLAN.md §4, §5, §10 and FORMAT_TURNIRA_FAZA2_PLAN.md §11). Every game is played with its hands, so a
// correction goes through the admin scorepad's service. Four tournaments:
// - A: 12 teams, 4 Kolos, playoff 4 with a repasaž (4, 4 and 3 drop after Kolos 2, 3 and 4: 12 → 8 → 4 → 1), from
//   Kolo 1 to the final: drops, Platili repasaž and its lock, a correction before Objavi, Obriši kolo, a team going
//   home, the playoff to the majority of its games and the corrections it refuses.
// - B: 3 teams (and one that never plays), 2 Kolos, playoff 4 without a repasaž, Automatska kola: the Swiss Kolos go
//   out by themselves, the playoff's first round waits, free passes, the final's Nedolazak.
// - C: 7 teams, 3 Kolos, playoff 4 with a repasaž: Glavna and Repasaž both odd share a mixed table.
// - D: 8 teams, 2 Kolos, playoff 8 without a repasaž: seed 1 doesn't come to its 1/4 finala (Nedolazak), and the final
//   standings read from the tables put it below the three that lost theirs at the table (DECISIONS 174).
// Run with `npm run test:db` and DATABASE_URL on a throwaway database with the migrations applied (it adds its own
// tournaments, teams and players and removes them afterwards). Never point it at production.

const tag = `ts${Date.now()}`;
const players: number[] = [];
const allTeams: number[] = [];
const tournaments: number[] = [];
let organizer = 0;

async function player(name: string, role: "PLAYER" | "ORGANIZER" = "PLAYER") {
  const p = await prisma.player.create({
    data: {first_name: tag, last_name: name, username: `${tag}${name}`.toLowerCase().slice(0, 20), password_hash: "x", email: `${tag}${name}@test.local`.toLowerCase(), player_role: role},
  });
  players.push(p.id);
  return p.id;
}

function request(over: Partial<TournamentRequest> = {}): TournamentRequest {
  return {
    name: `${tag} turnir`,
    date: leagueDateString(),
    gathering_time: null,
    start_time: null,
    location_id: null,
    rounds: 4,
    matches_per_round: 1,
    declarations: true,
    max_teams: 16,
    entry_fee: 20,
    rules_url: null,
    prizes: [],
    game_minutes: GAME_MINUTES_DEFAULT,
    score_threshold: MATCH_THRESHOLD,
    match_end: "S_OVIM_DOSTA",
    auto_publish: false,
    open_signups: false,
    hide_entries: false,
    organizer_phone: "+385 91 000 0001",
    format: "SWISS_PLAYOFF",
    playoff_size: 4,
    repechage: true,
    repechage_fee: 10,
    playoff_best_of: [3, 3],
    third_place_best_of: 1,
    ...over,
  } as TournamentRequest;
}

// A tournament with n teams of two players each, the first the strongest; players[i] are teams[i]'s
type Ctx = {id: number; teams: number[]; players: number[][]};

async function tournamentOf(key: string, n: number, over: Partial<TournamentRequest> = {}): Promise<Ctx> {
  const id = await createTournament(request(over), organizer);
  tournaments.push(id);
  const ctx: Ctx = {id, teams: [], players: []};
  for (let i = 0; i < n; i++) {
    const t = await prisma.team.create({data: {team_name: `${tag} ${key}${String(i + 1).padStart(2, "0")}`}});
    allTeams.push(t.team_id);
    ctx.teams.push(t.team_id);
    const two = [await player(`${key}${i}a`), await player(`${key}${i}b`)];
    ctx.players.push(two);
    for (const p of two) await prisma.teamPlayer.create({data: {team_id: t.team_id, player_id: p}});
    assert.equal(await adminAddTeam(id, t.team_id), "REGISTERED");
  }
  return ctx;
}

const viewer = (c: Ctx, teamId: number) => ({id: c.players[c.teams.indexOf(teamId)][0], player_role: "PLAYER"});
// Upravljanje turnirom as its organizer reads it (the screens' one read)
const adminRead = (c: Ctx) => getAdminTournament(c.id, {id: organizer, player_role: "ORGANIZER"});
const tablesOf = (c: Ctx, kolo: number) =>
  prisma.round.findMany({where: {tournamentRounds: {some: {tournament_id: c.id}}, round_number: kolo}, orderBy: [{table_number: "asc"}, {id: "asc"}]});
const entry = (c: Ctx, teamId: number) => prisma.tournamentTeam.findUniqueOrThrow({where: {tournament_id_team_id: {tournament_id: c.id, team_id: teamId}}});
const real = (ids: number[]) => ids.filter((x) => !isByeTeam(x));
const sorted = (ids: number[]) => [...ids].sort((a, b) => a - b);
const seated = async (c: Ctx, kolo: number) => sorted(real((await tablesOf(c, kolo)).flatMap((r) => [r.team1_id, r.team2_id])));
const tableOf = async (c: Ctx, kolo: number, team: number) => (await tablesOf(c, kolo)).find((r) => r.team1_id === team || r.team2_id === team)!;
const gamesOf = (roundId: number) => prisma.match.findMany({where: {round_id: roundId}, orderBy: {id: "asc"}});

// Kolo 1 is a random draw: seated again as 1st–2nd, 3rd–4th … (the last with the bye), so every run plays the same
async function fixedKolo1(c: Ctx) {
  await makeKoloDraft(c.id);
  const draft = await tablesOf(c, 1);
  const pairs: [number, number][] = [];
  for (let i = 0; i < c.teams.length; i += 2) pairs.push([c.teams[i], c.teams[i + 1] ?? BYE_TEAM_ID]);
  assert.equal(draft.length, pairs.length);
  for (let i = 0; i < draft.length; i++) await prisma.round.update({where: {id: draft[i].id}, data: {team1_id: pairs[i][0], team2_id: pairs[i][1], table_number: i + 1}});
  await publishKolo(c.id, 1);
}

// The stronger team (earlier in c.teams) wins, by a margin that grows with the square of the loser's place, so the
// differences of teams on the same points come apart (standingsOf checks it). Kolo 1 is fixed and the later Kolos are
// paired by the standings, so the run is the same every time.
// Treseta: the margins are a Golomb ruler (12 marks, length 85) moved up by 2, so no two differences and no two sums of
// two margins are the same, and each fits one custom hand, at most 99 (Bela: 610 + 13l² + 3l over 1001)
const MARGINS = [0, 2, 6, 24, 29, 40, 43, 55, 68, 75, 76, 85].map((x) => x + 2);
const margin = (c: Ctx, loser: number) => MARGINS[c.teams.indexOf(loser)];

// One game at a table, played in custom hands to the table's target (41, or a tournament's 51) and finished as Završi meč
// does: a margin under the target is the loser's target − 1 and then the winner's target − 1 + the margin, a larger one
// a single hand of margin : 0; upset: the weaker team wins it
async function playGame(c: Ctx, roundId: number, {upset = false}: {upset?: boolean} = {}) {
  const round = await prisma.round.findUniqueOrThrow({where: {id: roundId}});
  const stronger = c.teams.indexOf(round.team1_id) < c.teams.indexOf(round.team2_id) ? 1 : 2;
  const winner = upset ? 3 - stronger : stronger;
  const m = margin(c, winner === 1 ? round.team2_id : round.team1_id);
  const t = round.score_threshold;
  const hands = (m < t ? [[0, t - 1], [t - 1 + m, 0]] : [[m, 0]]).map(([w, l]) => (winner === 1 ? [w, l] : [l, w]));
  const match = (await prisma.ongoingMatch.findFirst({where: {round_id: roundId}, orderBy: {id: "desc"}})) ?? (await createOngoingMatch({round_id: roundId}));
  for (const [a, b] of hands) {
    await prisma.ongoingResult.create({data: {match_id: match.id, team1_game_points: a, team2_game_points: b, custom: true}});
  }
  await prisma.ongoingMatch.update({where: {id: match.id}, data: {player_pair1_score: hands.reduce((x, h) => x + h[0], 0), player_pair2_score: hands.reduce((x, h) => x + h[1], 0)}});
  const outcome = await finishOngoingMatch(match.id);
  if (outcome.roundFinished) await afterTableClosed(outcome.roundId);
  return outcome;
}

async function playTable(c: Ctx, roundId: number) {
  let open = (await prisma.round.findUniqueOrThrow({where: {id: roundId}})).open;
  while (open) open = !(await playGame(c, roundId)).roundFinished;
}

async function playKolo(c: Ctx, kolo: number) {
  for (const r of await tablesOf(c, kolo)) if (r.open) await playTable(c, r.id);
}

// The admin scorepad turns a finished game around: its last hand gives the loser the margin (updateHand), a custom hand
async function turnGame(matchId: number) {
  const hands = await prisma.result.findMany({where: {match_id: matchId}, orderBy: {result_id: "asc"}});
  const last = hands[hands.length - 1];
  const t1 = hands.reduce((s, h) => s + h.team1_game_points, 0);
  const t2 = hands.reduce((s, h) => s + h.team2_game_points, 0);
  const m = Math.abs(t1 - t2);
  const [p1, p2] = t1 > t2 ? [last.team1_game_points - m, last.team2_game_points + m] : [last.team1_game_points + m, last.team2_game_points - m];
  return updateHand("finished", last.result_id, {custom: true, points1: p1, points2: p2});
}

// The Swiss standings by the rule (points, then difference) from the stored tables. Asserts that no two of them are
// level on both, so the rule's head-to-head never decides and the expected values here stay plain.
async function standingsOf(c: Ctx, ids: number[], upTo: number) {
  const rows = await prisma.round.findMany({
    where: {tournamentRounds: {some: {tournament_id: c.id}}, status: "PUBLISHED", round_number: {lte: upTo}},
    include: {matches: true},
  });
  const pts = new Map(ids.map((x) => [x, 0]));
  const diff = new Map(ids.map((x) => [x, 0]));
  for (const r of rows) {
    const d = r.matches.reduce((s, m) => s + m.player_pair1_score - m.player_pair2_score, 0);
    for (const [team, w, sign] of [[r.team1_id, r.team1_wins, 1], [r.team2_id, r.team2_wins, -1]] as const) {
      if (!pts.has(team)) continue;
      pts.set(team, pts.get(team)! + w);
      diff.set(team, diff.get(team)! + sign * d);
    }
  }
  const keys = ids.map((x) => `${pts.get(x)}:${diff.get(x)}`);
  assert.equal(new Set(keys).size, ids.length, `level totals in the test's data: ${keys.join(" ")}`);
  return [...ids].sort((a, b) => pts.get(b)! - pts.get(a)! || diff.get(b)! - diff.get(a)!);
}

before(async () => {
  await prisma.team.upsert({where: {team_id: BYE_TEAM_ID}, update: {}, create: {team_id: BYE_TEAM_ID, team_name: `${tag} Bye`}});
  organizer = await player("org", "ORGANIZER");
});

after(async () => {
  const mine = {tournamentRounds: {some: {tournament_id: {in: tournaments}}}};
  await prisma.ongoingMatch.deleteMany({where: {round: mine}});
  await prisma.match.deleteMany({where: {round: mine}});
  await prisma.round.deleteMany({where: mine});
  await prisma.signupBan.deleteMany({where: {tournament_id: {in: tournaments}}});
  await prisma.tournament.deleteMany({where: {tournament_id: {in: tournaments}}});
  await prisma.teamPlayer.deleteMany({where: {team_id: {in: allTeams}}});
  await prisma.team.deleteMany({where: {team_id: {in: allTeams}}});
  await prisma.player.deleteMany({where: {id: {in: players}}});
  await prisma.$disconnect();
});

describe("A: 12 teams, 4 Kolos, playoff 4 with a repasaž", () => {
  let c: Ctx;
  let glavna2: number[] = [];
  let dropped2: number[] = [];
  let paid: number[] = [];
  let leaver = 0;

  before(async () => {
    c = await tournamentOf("A", 12);
  });

  // Glavna in Kolo 4: Kolo 3's Glavna less the teams stored as dropped after it
  const glavna4 = async () =>
    (await Promise.all(glavna2.map(async (x) => ((await entry(c, x)).eliminated_kolo == null ? x : null)))).filter((x): x is number => x != null);

  test("Kolo 1 is played by all 12; with a repasaž Kolo 2 waits as a draft even with Automatska kola on; Broj kola and Dodaj kolo are locked", async () => {
    // the form refuses Automatska kola with a repasaž (DECISIONS 157); a tournament that has it on anyway still waits,
    // so the repasaži can be collected before each Kolo
    await prisma.tournament.update({where: {tournament_id: c.id}, data: {auto_publish: true}});
    await fixedKolo1(c);
    await playKolo(c, 1);
    const k2 = await tablesOf(c, 2);
    assert.equal(k2.length, 6);
    assert.ok(k2.every((r) => r.status === "DRAFT" && !r.majority && r.bracket_slot == null && r.matches_per_round === 1));
    await assert.rejects(addKolo(c.id, 5), {message: STAGED_ROUNDS_FIXED});
    await assert.rejects(updateTournament(c.id, request({rounds: 5})), {message: STAGED_ROUNDS_LOCKED});
  });

  test("while Kolo 2 is played nobody has dropped yet, so no repasaž can be switched on", async () => {
    await publishKolo(c.id, 2);
    const k2 = await tablesOf(c, 2);
    for (const r of k2.slice(0, 5)) await playTable(c, r.id);
    // one table still played: whoever ends under the line, nobody has dropped yet
    for (const x of c.teams) await assert.rejects(setRepechage(c.id, x, true, organizer), {message: REPECHAGE_NOT_DROPPED});
    await playTable(c, k2[5].id);
  });

  test("after Kolo 2 the last 4 of Glavna drop: Kolo 3's draft seats the other 8, nothing is stored yet, and Glavna gets no repasaž", async () => {
    const order = await standingsOf(c, c.teams, 2);
    glavna2 = order.slice(0, 8);
    dropped2 = order.slice(8);
    assert.deepEqual(await seated(c, 3), sorted(glavna2));
    await assert.rejects(setRepechage(c.id, glavna2[0], true, organizer), {message: REPECHAGE_NOT_DROPPED});
    assert.equal((await entry(c, dropped2[0])).eliminated_kolo, null);
  });

  test("Platili repasaž for 3: they play Kolo 3 in Repasaž (Glavna 8, Repasaž 3: the bye is Repasaž's); switched off a team leaves the draft", async () => {
    paid = dropped2.slice(0, 3);
    for (const x of paid) await setRepechage(c.id, x, true, organizer);
    assert.equal((await entry(c, paid[0])).repechage_from, 3);
    assert.deepEqual(await seated(c, 3), sorted([...glavna2, ...paid]));
    const k3 = await tablesOf(c, 3);
    const bye = k3.find((r) => isByeTeam(r.team1_id) || isByeTeam(r.team2_id))!;
    assert.ok(paid.includes(bye.team1_id));
    for (const r of k3.filter((x) => glavna2.includes(x.team1_id))) assert.ok(glavna2.includes(r.team2_id));
    await setRepechage(c.id, paid[2], false, organizer);
    assert.deepEqual(await seated(c, 3), sorted([...glavna2, paid[0], paid[1]]));
    await setRepechage(c.id, paid[2], true, organizer);
  });

  test("a corrected Kolo 2 result lifts a paid team back over the line: the draft has it in Glavna, and Objavi takes its repasaž away", async () => {
    // the paid team just under the line won its Kolo 2 game after all (the scorepad's correction)
    const lifted = paid[0];
    const [game] = await gamesOf((await tableOf(c, 2, lifted)).id);
    await turnGame(game.id);
    const order = await standingsOf(c, c.teams, 2);
    assert.ok(order.indexOf(lifted) < 8, "the corrected team is above the line");
    glavna2 = order.slice(0, 8);
    dropped2 = order.slice(8);
    paid = paid.filter((x) => dropped2.includes(x));
    assert.deepEqual(await seated(c, 3), sorted([...glavna2, ...paid]));
    await publishKolo(c.id, 3);
    const e = await entry(c, lifted);
    assert.deepEqual([e.eliminated_kolo, e.repechage_from, e.repechage_at], [null, null, null]);
  });

  test("Objavi stored the drops after Kolo 2 and locked the repasaži from Kolo 3", async () => {
    for (const x of dropped2) assert.equal((await entry(c, x)).eliminated_kolo, 2);
    for (const x of glavna2) assert.equal((await entry(c, x)).eliminated_kolo, null);
    await assert.rejects(setRepechage(c.id, paid[0], false, organizer), /Repasaž je zaključan/);
  });

  test("while it is played the players see no team out of Glavna without a repasaž, their own excepted, and the organizer all; a team out is no team joining late", async () => {
    // DECISIONS 170, §11 B3
    const unpaid = dropped2.filter((x) => !paid.includes(x));
    assert.ok(unpaid.length > 0 && paid.length > 0);
    const ids = (r: TournamentResults) => sorted(r.standings.map((x) => x.team_id));
    const glavnaPlayer = await getTournamentResults(c.id, viewer(c, glavna2[0]));
    assert.deepEqual(ids(glavnaPlayer), sorted([...glavna2, ...paid]));
    assert.ok(!glavnaPlayer.stage!.teams.some((x) => unpaid.includes(x.team_id)));
    assert.ok(!glavnaPlayer.stage!.glavna.some((x) => unpaid.includes(x.team_id)));
    assert.deepEqual(ids(await getTournamentResults(c.id, null)), sorted([...glavna2, ...paid]));
    // an unpaid team's player keeps its own team
    const own = await getTournamentResults(c.id, viewer(c, unpaid[0]));
    assert.deepEqual(ids(own), sorted([...glavna2, ...paid, unpaid[0]]));
    assert.ok(own.stage!.teams.some((x) => x.team_id === unpaid[0] && x.stage === "dropped"));
    assert.ok(!own.stage!.teams.some((x) => unpaid.slice(1).includes(x.team_id)));
    // whoever runs it sees every team
    assert.deepEqual(ids(await getTournamentResults(c.id, {id: organizer, player_role: "ORGANIZER"})), sorted(c.teams));
    // out of Glavna with Kolo 3 out and no table in it: not "Uskačete sljedeće kolo" (Švicarac + playoff takes nobody in)
    assert.equal((await getTournamentDetail(c.id, viewer(c, unpaid[0]))).me?.plays_from, null);
    assert.equal((await getTournamentDetail(c.id, viewer(c, glavna2[0]))).me?.plays_from, null);
  });

  test("Obriši kolo 3 (published, not played): the drops after Kolo 2 are counted again and the repasaži open; made and published again", async () => {
    await deleteKolo(c.id, 3);
    for (const x of dropped2) assert.equal((await entry(c, x)).eliminated_kolo, null);
    await setRepechage(c.id, paid[0], false, organizer);
    assert.equal((await entry(c, paid[0])).repechage_from, null);
    await setRepechage(c.id, paid[0], true, organizer);
    await makeKoloDraft(c.id);
    assert.deepEqual(await seated(c, 3), sorted([...glavna2, ...paid]));
    await publishKolo(c.id, 3);
    for (const x of dropped2) assert.equal((await entry(c, x)).eliminated_kolo, 2);
    // a late payment plays from Kolo 4
    const late = dropped2.find((x) => !paid.includes(x))!;
    await setRepechage(c.id, late, true, organizer);
    assert.equal((await entry(c, late)).repechage_from, 4);
    paid.push(late);
  });

  test("a Glavna team that goes home (Odlazimo) after Kolo 3 is one of its 4 drops: only 3 more drop by the standings", async () => {
    await playKolo(c, 3);
    const glavna = await standingsOf(c, glavna2, 3);
    leaver = glavna[0];
    await arrivalAction(c.id, viewer(c, leaver), "leave");
    await assert.rejects(setRepechage(c.id, leaver, true, organizer), {message: "Ekipa je otišla s turnira."});
    const rest = glavna.filter((x) => x !== leaver);
    const stays = rest.slice(0, 4);
    const drops = rest.slice(4);
    assert.equal(drops.length, 3);
    const k4 = await seated(c, 4);
    for (const x of stays) assert.ok(k4.includes(x));
    for (const x of [leaver, ...drops]) assert.ok(!k4.includes(x));
    for (const x of paid) assert.ok(k4.includes(x));
    await publishKolo(c.id, 4);
    for (const x of [leaver, ...drops]) assert.equal((await entry(c, x)).eliminated_kolo, 3);
  });

  test("after Kolo 4 the playoff's first round waits as a draft; new games for its rounds (Podaci) make it again", async () => {
    await playKolo(c, 4);
    const k5 = await tablesOf(c, 5);
    assert.equal(k5.length, 2);
    assert.ok(k5.every((r) => r.majority && r.matches_per_round === 3 && r.status === "DRAFT"));
    assert.deepEqual(k5.map((r) => [r.bracket_slot, r.table_number]), [[1, 1], [2, 2]]);
    // every Swiss Kolo played and the playoff not out yet: the tournament is still on, not over
    assert.equal((await loadSnapshot(c.id, null))!.phase, "active");
    // Složi ponovo with Pušački stolovi: a playoff round's tables stay numbered by their place, none a smoking one
    await makeKoloDraft(c.id, {redo: true, smokingTables: [1, 2]});
    assert.deepEqual((await tablesOf(c, 5)).map((r) => [r.bracket_slot, r.table_number, r.smoking_table]), [[1, 1, false], [2, 2, false]]);
    await updateTournament(c.id, request({playoff_best_of: [5, 3]}));
    await ensureNextKoloDraft(c.id);
    assert.ok((await tablesOf(c, 5)).every((r) => r.matches_per_round === 5 && r.status === "DRAFT"));
    await updateTournament(c.id, request({playoff_best_of: [3, 3]}));
    await ensureNextKoloDraft(c.id);
    assert.ok((await tablesOf(c, 5)).every((r) => r.matches_per_round === 3 && r.status === "DRAFT"));
  });

  test("a corrected Kolo 4 result that changes Glavna's first makes the playoff draft again; corrected back, as before", async () => {
    const glavna = await glavna4();
    const first = (await standingsOf(c, glavna, 4))[0];
    assert.equal((await tablesOf(c, 5)).find((r) => r.bracket_slot === 1)!.team1_id, first);
    const [game] = await gamesOf((await tableOf(c, 4, first)).id);
    await turnGame(game.id);
    const firstNow = (await standingsOf(c, glavna, 4))[0];
    assert.notEqual(firstNow, first);
    assert.equal((await tablesOf(c, 5)).find((r) => r.bracket_slot === 1)!.team1_id, firstNow);
    await turnGame(game.id);
    assert.equal((await tablesOf(c, 5)).find((r) => r.bracket_slot === 1)!.team1_id, first);
  });

  test("the playoff: Glavna's one team is seed 1 and Repasaž's best 3 the rest, places 1–4 and 2–3; one out after Kolo 4 that pays joins Repasaž's standings", async () => {
    const [first, ...outAfter4] = await standingsOf(c, await glavna4(), 4);
    assert.equal(outAfter4.length, 3);
    await setRepechage(c.id, outAfter4[0], true, organizer);
    assert.equal((await entry(c, outAfter4[0])).repechage_from, 5);
    const [r1, r2, r3] = await standingsOf(c, [...paid, outAfter4[0]], 4);
    const k5 = await tablesOf(c, 5);
    const at = (slot: number) => k5.find((r) => r.bracket_slot === slot)!;
    assert.deepEqual([at(1).team1_id, at(1).team2_id], [first, r3]);
    assert.deepEqual([at(2).team1_id, at(2).team2_id], [r1, r2]);
    await publishKolo(c.id, 5);
    for (const x of outAfter4) assert.equal((await entry(c, x)).eliminated_kolo, 4);
    await assert.rejects(setRepechage(c.id, outAfter4[1], true, organizer), /Playoff je počeo/);
  });

  test("no Novi stol and no changed pair in a playoff round: its tables are the bracket's places", async () => {
    const inPlayoff = await seated(c, 5);
    const free = dropped2.filter((x) => !inPlayoff.includes(x)).slice(0, 2);
    assert.equal(free.length, 2);
    await assert.rejects(addCompetitionTable({kind: "tournament", id: c.id}, new Date(), 5, free[0], free[1]), /U playoffu se stolovi ne dodaju/);
    const [t1] = await tablesOf(c, 5);
    await assert.rejects(editTablePair(t1.id, t1.team1_id, BYE_TEAM_ID), {message: PLAYOFF_PAIRS_FIXED});
    await assert.rejects(editTablePair(t1.id, t1.team1_id, free[0]), {message: PLAYOFF_PAIRS_FIXED});
    const after = await prisma.round.findUniqueOrThrow({where: {id: t1.id}});
    assert.deepEqual([after.team1_id, after.team2_id, after.team1_wins, after.team2_wins], [t1.team1_id, t1.team2_id, 0, 0]);
  });

  test("a playoff table is won at 2 games of 3: 1:0 goes on, 2:0 closes it and no third game opens", async () => {
    const t1 = (await tablesOf(c, 5)).find((r) => r.bracket_slot === 1)!;
    assert.equal((await playGame(c, t1.id)).roundFinished, false);
    assert.equal((await playGame(c, t1.id)).roundFinished, true);
    const closed = await prisma.round.findUniqueOrThrow({where: {id: t1.id}});
    assert.deepEqual([closed.open, Math.max(closed.team1_wins, closed.team2_wins), Math.min(closed.team1_wins, closed.team2_wins)], [false, 2, 0]);
    await assert.rejects(createOngoingMatch({round_id: t1.id}), /već završena/);
    assert.equal((await gamesOf(t1.id)).length, 2);
  });

  test("a correction that would decide a playoff match while a game is still to be played is refused", async () => {
    const t2 = (await tablesOf(c, 5)).find((r) => r.bracket_slot === 2)!;
    await playGame(c, t2.id);
    assert.equal((await playGame(c, t2.id, {upset: true})).roundFinished, false);
    const [, second] = await gamesOf(t2.id);
    // 1:1 and the third game to come: turning the second game around would make it 2:0
    await assert.rejects(turnGame(second.id), /odlučio meč playoffa dok se za stolom igra/);
    assert.deepEqual(await prisma.round.findUniqueOrThrow({where: {id: t2.id}, select: {team1_wins: true, team2_wins: true, open: true}}), {team1_wins: 1, team2_wins: 1, open: true});
    await playGame(c, t2.id);
  });

  test("the semi-finals over, the final round goes out by itself: the final (place 1, best of 3) and the match for 3rd place (place 2, 1 game)", async () => {
    const semis = await tablesOf(c, 5);
    assert.ok(semis.every((r) => !r.open));
    const winners = semis.map((r) => (r.team1_wins > r.team2_wins ? r.team1_id : r.team2_id));
    const losers = semis.map((r) => (r.team1_wins > r.team2_wins ? r.team2_id : r.team1_id));
    const k6 = await tablesOf(c, 6);
    assert.equal(k6.length, 2);
    assert.ok(k6.every((r) => r.status === "PUBLISHED" && r.majority));
    const final = k6.find((r) => r.bracket_slot === 1)!;
    const third = k6.find((r) => r.bracket_slot === 2)!;
    assert.deepEqual(sorted([final.team1_id, final.team2_id]), sorted(winners));
    assert.deepEqual(sorted([third.team1_id, third.team2_id]), sorted(losers));
    assert.deepEqual([final.matches_per_round, third.matches_per_round], [3, 1]);
    await assert.rejects(deleteKolo(c.id, 5, {withResults: true}), {message: STAGED_DELETE_LAST});
    // the screens read the tables as the playoff's: their place, name and games; every Kolo is out, nothing to make
    const a = await adminRead(c);
    const named = (n: number) => a.results.kolos.find((k) => k.number === n)!.tables.map((x) => x.playoff).sort((x, y) => x!.slot - y!.slot);
    assert.deepEqual(named(5), [
      {slot: 1, name: "1/2 finala", best_of: 3},
      {slot: 2, name: "1/2 finala", best_of: 3},
    ]);
    assert.deepEqual(named(6), [
      {slot: 1, name: "Finale", best_of: 3},
      {slot: 2, name: "Za 3. mjesto", best_of: 1},
    ]);
    assert.ok(a.results.kolos.find((k) => k.number === 4)!.tables.every((x) => x.playoff == null));
    assert.equal(a.next_kolo, null);
  });

  test("once the final round is out a semi-final's winner can't change, nor can its match be left without one", async () => {
    const t2 = (await tablesOf(c, 5)).find((r) => r.bracket_slot === 2)!;
    const [first, , third] = await gamesOf(t2.id);
    // 2:1: turning the first game around makes it 1:2, the other team goes on
    await assert.rejects(turnGame(first.id), /sljedeća runda je već složena/);
    // the last game's last hand gone: that game has no winner and the match is 1:1
    const hands = await prisma.result.findMany({where: {match_id: third.id}, orderBy: {result_id: "asc"}});
    await assert.rejects(deleteHand("finished", hands[1].result_id, {allowNoWinner: true}), /bez pobjednika/);
    const after = await prisma.round.findUniqueOrThrow({where: {id: t2.id}});
    assert.deepEqual([Math.max(after.team1_wins, after.team2_wins), Math.min(after.team1_wins, after.team2_wins)], [2, 1]);
  });

  test("in the playoff: no Odlazimo, and a team that went home doesn't come back, by Tu smo nor by Vrati ekipu", async () => {
    const [t1] = await tablesOf(c, 6);
    await assert.rejects(arrivalAction(c.id, viewer(c, t1.team1_id), "leave"), {message: STAGED_NO_LEAVING});
    await assert.rejects(arrivalAction(c.id, viewer(c, leaver), "join"), {message: STAGED_PLAYOFF_STARTED});
    // Odlazimo left it inactive: the organizer can't switch it back on
    assert.equal((await entry(c, leaver)).excluded_at, null);
    await assert.rejects(adminSetActive(c.id, leaver, true), {message: STAGED_PLAYOFF_STARTED});
    assert.equal((await entry(c, leaver)).active, false);
    // a team excluded in the playoff isn't brought back by Vrati ekipu
    const out = dropped2.find((x) => !paid.includes(x))!;
    await excludeTeam(c.id, out);
    await assert.rejects(restoreTeam(c.id, out), {message: STAGED_PLAYOFF_STARTED});
    assert.notEqual((await entry(c, out)).excluded_at, null);
  });

  test("the final and the match for 3rd place played: the tournament is over, and its standings count the Swiss Kolos only", async () => {
    assert.equal((await loadSnapshot(c.id, null))!.phase, "active");
    for (const r of await tablesOf(c, 6)) await playTable(c, r.id);
    const s = (await loadSnapshot(c.id, null))!;
    assert.equal(s.phase, "finished");
    const final = (await tablesOf(c, 6)).find((r) => r.bracket_slot === 1)!;
    const champion = final.team1_wins > final.team2_wins ? final.team1_id : final.team2_id;
    // the champion's Swiss tables (a team that paid its repasaž late missed a Kolo), not its playoff ones
    const tables = await prisma.round.findMany({where: {tournamentRounds: {some: {tournament_id: c.id}}, OR: [{team1_id: champion}, {team2_id: champion}]}, select: {round_number: true}});
    const swiss = tables.filter((r) => r.round_number <= 4).length;
    assert.ok(tables.length >= swiss + 2);
    assert.equal(s.standings.find((r) => r.team_id === champion)!.totals.played, swiss);
    assert.equal(await prisma.round.count({where: {tournamentRounds: {some: {tournament_id: c.id}}, round_number: {gt: 6}}}), 0);
    // the screens: the final's winner is the tournament's, and the standings open with the final round's four (§11 D)
    const k6 = await tablesOf(c, 6);
    const third = k6.find((r) => r.bracket_slot === 2)!;
    const won = (r: typeof final) => (r.team1_wins > r.team2_wins ? [r.team1_id, r.team2_id] : [r.team2_id, r.team1_id]);
    const a = await adminRead(c);
    assert.equal(a.winner?.team_id, champion);
    assert.deepEqual(a.results.stage!.final_places!.slice(0, 4), [...won(final), ...won(third)]);
    assert.deepEqual(a.results.standings.slice(0, 4).map((r) => r.team_id), [...won(final), ...won(third)]);
  });

  test("Obriši kolo 6 with its results: the tournament is played again, and the page's read brings the round back only as a draft", async () => {
    // a played Kolo goes only with its results, asked for
    await assert.rejects(deleteKolo(c.id, 6), /brisanje briše i rezultate/);
    assert.equal((await tablesOf(c, 6)).length, 2);
    await deleteKolo(c.id, 6, {withResults: true});
    assert.equal((await tablesOf(c, 6)).length, 0);
    assert.equal((await prisma.tournament.findUniqueOrThrow({where: {tournament_id: c.id}})).rounds, 4);
    assert.equal((await loadSnapshot(c.id, null))!.phase, "active");
    // Složi offers the final round again: the Kolos to make count the playoff's rounds, not Broj kola
    assert.equal((await adminRead(c)).next_kolo?.number, 6);
    await ensureNextKoloDraft(c.id);
    const k6 = await tablesOf(c, 6);
    assert.equal(k6.length, 2);
    assert.ok(k6.every((r) => r.status === "DRAFT"));
  });

  test("a playoff draft seating teams its plan doesn't is refused at Objavi", async () => {
    const k6 = await tablesOf(c, 6);
    const other = c.teams.find((x) => !k6.some((r) => r.team1_id === x || r.team2_id === x))!;
    await prisma.round.update({where: {id: k6[0].id}, data: {team1_id: other}});
    await assert.rejects(publishKolo(c.id, 6), StaleDraftError);
  });

  test("the database keeps a table's games and a team's repasaž consistent", async () => {
    const swiss = (await tablesOf(c, 1))[0];
    const playoff = (await tablesOf(c, 5))[0];
    const refused = /violates check constraint/;
    // a Swiss table plays 1 or 2 games and has no place; a playoff table has its place
    await assert.rejects(prisma.round.update({where: {id: swiss.id}, data: {matches_per_round: 3}}), refused);
    await assert.rejects(prisma.round.update({where: {id: swiss.id}, data: {bracket_slot: 3}}), refused);
    await assert.rejects(prisma.round.update({where: {id: playoff.id}, data: {bracket_slot: null}}), refused);
    // a playoff table plays 1, 3, 5, 7 or 9 games: never an even number, which has no majority
    await assert.rejects(prisma.round.update({where: {id: playoff.id}, data: {matches_per_round: 2}}), refused);
    await assert.rejects(prisma.round.update({where: {id: playoff.id}, data: {matches_per_round: 11}}), refused);
    // Repasaž from a Kolo after the one the team dropped after, with when it was switched on
    const key = {tournament_id_team_id: {tournament_id: c.id, team_id: c.teams[0]}};
    await assert.rejects(prisma.tournamentTeam.update({where: key, data: {eliminated_kolo: 3, repechage_from: 3, repechage_at: new Date()}}), refused);
    await assert.rejects(prisma.tournamentTeam.update({where: key, data: {eliminated_kolo: 2, repechage_from: 3, repechage_at: null}}), refused);
    await assert.rejects(prisma.tournamentTeam.update({where: key, data: {eliminated_kolo: 0}}), refused);
  });
});

describe("B: 3 teams, 2 Kolos, playoff 4 without a repasaž, Automatska kola", () => {
  let c: Ctx;
  let idle: Ctx;

  before(async () => {
    const all = await tournamentOf("B", 4, {rounds: 2, repechage: false, repechage_fee: 0, auto_publish: true, playoff_best_of: [3, 5], third_place_best_of: 1});
    // the 4th team never plays: it isn't in the Kolos (Aktivna off)
    idle = all;
    c = {id: all.id, teams: all.teams.slice(0, 3), players: all.players.slice(0, 3)};
    await adminSetActive(all.id, all.teams[3], false);
  });

  test("Kolo 1 is published by the organizer; once it is played Kolo 2 goes out by itself", async () => {
    await fixedKolo1(c);
    await playKolo(c, 1);
    const k2 = await tablesOf(c, 2);
    assert.equal(k2.length, 2);
    assert.ok(k2.every((r) => r.status === "PUBLISHED"));
  });

  test("a team that didn't play Kolo 1 doesn't come in after the start, by Tu smo nor by Aktivna; a tournament without a repasaž has none", async () => {
    await assert.rejects(arrivalAction(c.id, viewer(idle, idle.teams[3]), "join"), {message: STAGED_NO_JOINING});
    await assert.rejects(adminSetActive(c.id, idle.teams[3], true), {message: STAGED_NO_JOINING});
    assert.equal((await entry(c, idle.teams[3])).active, false);
    await assert.rejects(setRepechage(c.id, c.teams[2], true, organizer), {message: "Ovaj turnir nema repasaž."});
  });

  test("Kolo 2 played: the playoff's first round waits as a draft; published, seed 1's free pass is won at once by the majority (2:0)", async () => {
    await playKolo(c, 2);
    assert.ok((await tablesOf(c, 3)).every((r) => r.status === "DRAFT"));
    const seeds = await standingsOf(c, c.teams, 2);
    await publishKolo(c.id, 3);
    const tables = await tablesOf(c, 3);
    const pass = tables.find((r) => r.bracket_slot === 1)!;
    assert.deepEqual([pass.team1_id, pass.team2_id, pass.team1_wins, pass.team2_wins, pass.open], [seeds[0], BYE_TEAM_ID, 2, 0, false]);
    const semi = tables.find((r) => r.bracket_slot === 2)!;
    assert.deepEqual([semi.team1_id, semi.team2_id], [seeds[1], seeds[2]]);
  });

  test("the other semi-final played: the final (5 games) goes out by itself, and the match for 3rd place is the loser's free pass (1:0)", async () => {
    const semi = (await tablesOf(c, 3)).find((r) => r.bracket_slot === 2)!;
    await playTable(c, semi.id);
    const played = await prisma.round.findUniqueOrThrow({where: {id: semi.id}});
    const [won, lost] = played.team1_wins > played.team2_wins ? [played.team1_id, played.team2_id] : [played.team2_id, played.team1_id];
    const k4 = await tablesOf(c, 4);
    const final = k4.find((r) => r.bracket_slot === 1)!;
    const third = k4.find((r) => r.bracket_slot === 2)!;
    assert.deepEqual([final.status, final.matches_per_round, final.open], ["PUBLISHED", 5, true]);
    assert.ok([final.team1_id, final.team2_id].includes(won));
    assert.deepEqual([third.team1_id, third.team2_id, third.team1_wins, third.open], [lost, BYE_TEAM_ID, 1, false]);
  });

  test("nobody sits at the final: skipped by the clock, then Uredi ishod gives the match to a team with 3 of 5", async () => {
    const final = (await tablesOf(c, 4)).find((r) => r.bracket_slot === 1)!;
    const skipped = await skipDueTables(c.id, new Date(Date.now() + 20 * 60_000));
    assert.ok(skipped.includes(final.id));
    await setTableOutcome(c.id, final.id, "TEAM1", organizer);
    const done = await prisma.round.findUniqueOrThrow({where: {id: final.id}});
    assert.deepEqual([done.team1_wins, done.team2_wins, done.open], [3, 0, false]);
    // Treseta: as many matches as win it (3 of 5, not 5), each NO_SHOW_SCORE (5 : 0) to team1 by winner_side
    const games = await gamesOf(final.id);
    assert.deepEqual(games.map((m) => [m.player_pair1_score, m.player_pair2_score, m.winner_side, m.score_threshold]), Array(3).fill([...NO_SHOW_SCORE, 1, MATCH_THRESHOLD]));
    assert.equal((await loadSnapshot(c.id, null))!.phase, "finished");
  });
});

// Treseta: Igra se do and Kraj partije are Treseta's own (BELA_SYNC.md · Turniri): the tables Švicarac + playoff makes
// after Kolo 1 (createStageTables: Glavna's Kolos and the playoff's rounds) and their byes take the tournament's
describe("E: 5 teams to 51 \"na prolaz\", 2 Kolos, playoff 4: every table after Kolo 1 plays as the tournament says", () => {
  let c: Ctx;

  before(async () => {
    c = await tournamentOf("E", 5, {rounds: 2, repechage: false, repechage_fee: 0, playoff_best_of: [1, 1], third_place_best_of: 1, score_threshold: 51, match_end: "NA_PROLAZ"});
    await fixedKolo1(c);
  });

  test("Kolo 2's tables and its bye, then the playoff's, are to 51 \"na prolaz\", the bye's matches too", async () => {
    await playKolo(c, 1);
    if ((await tablesOf(c, 2)).length === 0) await makeKoloDraft(c.id);
    await publishKolo(c.id, 2);
    const k2 = await tablesOf(c, 2);
    assert.ok(k2.length > 0 && k2.some((r) => isByeTeam(r.team1_id) || isByeTeam(r.team2_id)));
    for (const r of k2) assert.deepEqual([r.score_threshold, r.match_end], [51, "NA_PROLAZ"], `Kolo 2 table ${r.id}`);
    const bye = k2.find((r) => isByeTeam(r.team1_id) || isByeTeam(r.team2_id))!;
    assert.ok((await gamesOf(bye.id)).every((m) => m.score_threshold === 51));

    await playKolo(c, 2);
    if ((await tablesOf(c, 3)).length === 0) await makeKoloDraft(c.id);
    const k3 = await tablesOf(c, 3);
    assert.ok(k3.length > 0 && k3.every((r) => r.majority));
    for (const r of k3) assert.deepEqual([r.score_threshold, r.match_end], [51, "NA_PROLAZ"], `playoff table ${r.id}`);
  });
});

describe("D: 8 teams, 2 Kolos, playoff 8 without a repasaž: a team doesn't come to its 1/4 finala", () => {
  let c: Ctx;

  before(async () => {
    c = await tournamentOf("D", 8, {rounds: 2, repechage: false, repechage_fee: 0, playoff_size: 8, playoff_best_of: [1, 1, 1], third_place_best_of: 1});
  });

  test("the final standings read from the tables: seed 1 doesn't come to its 1/4 finala and is below the three that lost theirs at the table (DECISIONS 174)", async () => {
    await fixedKolo1(c);
    await playKolo(c, 1);
    await publishKolo(c.id, 2);
    await playKolo(c, 2);
    const seeds = await standingsOf(c, c.teams, 2);
    await publishKolo(c.id, 3);
    const quarter = await tablesOf(c, 3);
    // seed 1's opponent says Ne, nisu došli at 7 minutes: seed 1 is out, its opponent goes on
    const away = quarter.find((r) => r.team1_id === seeds[0] || r.team2_id === seeds[0])!;
    const here = away.team1_id === seeds[0] ? away.team2_id : away.team1_id;
    await prisma.round.update({where: {id: away.id}, data: {published_at: new Date(Date.now() - 7 * 60_000)}});
    assert.equal(await answerAttendance(away.id, viewer(c, here), "NO_SHOW"), "NO_SHOW");
    for (const r of quarter) if (r.id !== away.id) await playTable(c, r.id);
    // the 1/2 finala, then the final and the match for 3rd place, go out by themselves
    await playKolo(c, 4);
    await playKolo(c, 5);
    const lost = (r: {team1_id: number; team2_id: number; team1_wins: number; team2_wins: number}) => (r.team1_wins > r.team2_wins ? r.team2_id : r.team1_id);
    const atTable = (await tablesOf(c, 3)).filter((r) => r.id !== away.id).map(lost).sort((a, b) => seeds.indexOf(a) - seeds.indexOf(b));
    const a = await adminRead(c);
    assert.equal(a.phase, "finished");
    assert.deepEqual(a.results.stage!.final_places!.slice(4, 8), [...atTable, seeds[0]]);
  });
});

describe("C: 7 teams, 3 Kolos, playoff 4 with a repasaž", () => {
  let c: Ctx;

  before(async () => {
    c = await tournamentOf("C", 7, {rounds: 3});
  });

  test("before Kolo 1 there is no repasaž to switch on", async () => {
    await assert.rejects(setRepechage(c.id, c.teams[6], true, organizer), /Turnir još nije počeo/);
  });

  test("a team of Kolo 1 that goes home while Kolo 2 waits leaves its draft, and comes back into it by Tu smo; excluded, by Vrati ekipu", async () => {
    await fixedKolo1(c);
    await playKolo(c, 1);
    const all = sorted(c.teams);
    assert.deepEqual(await seated(c, 2), all);
    const home = c.teams[3];
    await arrivalAction(c.id, viewer(c, home), "leave");
    assert.deepEqual(await seated(c, 2), all.filter((x) => x !== home));
    await arrivalAction(c.id, viewer(c, home), "join");
    assert.deepEqual(await seated(c, 2), all);
    // Isključi takes it out of the draft, Vrati ekipu brings it back
    await excludeTeam(c.id, home);
    assert.deepEqual(await seated(c, 2), all.filter((x) => x !== home));
    await restoreTeam(c.id, home);
    assert.deepEqual(await seated(c, 2), all);
  });

  test("Glavna of 3 and Repasaž of 1 share a mixed table: Glavna's last plays Repasaž's one team", async () => {
    await publishKolo(c.id, 2);
    await playKolo(c, 2);
    // 7 → 3 after Kolo 2 (4 drop), 3 → 1 after Kolo 3
    const order = await standingsOf(c, c.teams, 2);
    const glavna = order.slice(0, 3);
    const dropped = order.slice(3);
    await setRepechage(c.id, dropped[0], true, organizer);
    const k3 = await tablesOf(c, 3);
    assert.equal(k3.length, 2);
    const pair = (a: number, b: number) => k3.some((r) => sorted([r.team1_id, r.team2_id]).join() === sorted([a, b]).join());
    assert.ok(pair(glavna[0], glavna[1]));
    assert.ok(pair(glavna[2], dropped[0]), "Glavna's last plays Repasaž's one team");
  });
});
