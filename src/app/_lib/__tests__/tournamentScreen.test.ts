import assert from "node:assert/strict";
import {test} from "node:test";
import type {KoloTable, KoloView, TournamentStage, TournamentStageKolo, TournamentStageTeam, TournamentStandingsItem} from "@/app/_interfaces/tournament";
import {koloColumns, playoffBracket, SCREEN_TURN_MS, screenPageAt, screenPageRows, screenPages, screenPick} from "@/app/_lib/ui/tournamentScreen";

// Kolo preko cijelog ekrana for Švicarac + playoff (FD7–FD9, note ft-d5; DECISIONS 171): the tables in Glavna's and
// Repasaž's columns, the standings turning every 10 s in pages, the playoff's tree

const member = (team_id: number, over: Partial<TournamentStageTeam> = {}): TournamentStageTeam => ({team_id, stage: "glavna", after: null, from: null, repechage: "off", seed: null, final: false, ...over});
const row = (i: number): TournamentStandingsItem => ({team_id: i, team_name: `Ekipa ${i}`, players: [], points: 0, wins: 0, draws: 0, losses: 0, diff: 0, played: 0}) as unknown as TournamentStandingsItem;
const rows = (n: number, start = 1) => Array.from({length: n}, (_, i) => row(start + i));

const swiss = (number: number, over: Partial<TournamentStageKolo> = {}): TournamentStageKolo => ({
  number,
  name: `Kolo ${number}`,
  pill: String(number),
  playoff: false,
  drops: null,
  dropped: false,
  keep: null,
  tables: null,
  best_of: null,
  third_best_of: null,
  ...over,
});
const round = (number: number, name: string, pill: string, tables: number, best_of: number, third_best_of: number | null = null): TournamentStageKolo =>
  swiss(number, {name, pill, playoff: true, tables, best_of, third_best_of});

const STAGE: TournamentStage = {
  kolo_count: 7,
  swiss_kolos: 4,
  repechage: true,
  repechage_fee: 10,
  kolos: [swiss(1), swiss(2, {drops: 4}), swiss(3, {drops: 2}), swiss(4, {drops: 2, keep: 4})],
  glavna: rows(10),
  drop_line: 8,
  dropping_after: 3,
  repasaz: rows(4, 11),
  playoff_line: 2,
  from_glavna: 4,
  swiss_over: false,
  playoff_started: false,
  teams: [],
  unpaid: [],
  final_places: null,
};

type Seat = Pick<KoloTable, "id" | "team1_id" | "team2_id" | "playoff">;
const seat = (id: number, team1_id: number, team2_id: number, playoff: KoloTable["playoff"] = null): Seat => ({id, team1_id, team2_id, playoff});

test("a Swiss Kolo's tables go in Repasaž's column when their teams play in Repasaž that Kolo; the table of both is Glavna's", () => {
  // 1–2 and 5 in Glavna, 3, 4 and 6 paid for Repasaž from Kolo 3, 7 paid from Kolo 4; 8 played Repasaž from Kolo 3 and
  // has left since
  const stage = {
    repechage: true,
    teams: [member(1), member(2), member(5), member(3, {stage: "repasaz", from: 3}), member(4, {stage: "repasaz", from: 3}), member(6, {stage: "repasaz", from: 3}), member(7, {stage: "repasaz", from: 4}), member(8, {stage: "gone", from: 3, after: 3})],
  };
  // Glavna odd: its last (5) plays a Repasaž team (6), and that table is Glavna's, also with the Repasaž team first;
  // Repasaž's odd team plays the bye (team 0) in Repasaž's column
  const tables = [seat(10, 1, 2), seat(11, 5, 6), seat(12, 3, 4), seat(13, 8, 0)];
  assert.deepEqual(koloColumns(stage, 3, tables), {glavna: [seat(10, 1, 2), seat(11, 5, 6)], repasaz: [seat(12, 3, 4), seat(13, 8, 0)]});
  assert.deepEqual(koloColumns(stage, 3, [seat(11, 6, 5), seat(12, 3, 4)]), {glavna: [seat(11, 6, 5)], repasaz: [seat(12, 3, 4)]});
  // Kolo 2: nobody in Repasaž yet, one column as in a plain Švicarac
  assert.equal(koloColumns(stage, 2, [seat(10, 1, 2), seat(12, 3, 4)]), null);
  // 7 paid from Kolo 4: in Kolo 3 it was still out, so a table of it in Kolo 3 can't be Repasaž's
  assert.deepEqual(koloColumns(stage, 3, [seat(10, 1, 2), seat(14, 7, 6), seat(12, 3, 4)])?.repasaz, [seat(12, 3, 4)]);
  // without a repasaž, and for a playoff round: one column
  assert.equal(koloColumns({...stage, repechage: false}, 3, tables), null);
  assert.equal(koloColumns(stage, 5, [seat(20, 1, 3, {slot: 1, name: "1/2 finala", best_of: 3}), seat(21, 3, 4, {slot: 2, name: "1/2 finala", best_of: 3})]), null);
  assert.equal(koloColumns(null, 3, tables), null);
});

test("the standings turn Glavna then Repasaž, each on one page when it fits, with its line", () => {
  const pages = screenPages(STAGE, 20);
  assert.deepEqual(
    pages.map((p) => [p.title, p.page, p.pages, p.from, p.rows.length, p.total, p.lines.map((l) => `${l.at} ${l.label}`)]),
    [
      ["Glavna", 1, 1, 0, 10, 10, ["8 Ispadaju nakon Kola 3 · 2 ekipe"]],
      ["Repasaž", 1, 1, 0, 4, 4, ["2 U playoff idu prvih 2"]],
    ],
  );
});

test("a standings longer than the screen goes in pages as equal as they come, its line on the page of the row above it", () => {
  // Repasaž 22 with the playoff's 12, 20 rows fit (19 beside the line): 11 and 11, the line under the 1st row of page 2
  const long = {...STAGE, repasaz: rows(22, 11), playoff_line: 12};
  const rep = screenPages(long, 20).filter((p) => p.pool === "repasaz");
  assert.deepEqual(
    rep.map((p) => [p.page, p.pages, p.from, p.rows.map((r) => r.team_id)[0], p.rows.length, p.lines.map((l) => l.at)]),
    [
      [1, 2, 0, 11, 11, []],
      [2, 2, 11, 22, 11, [1]],
    ],
  );
  // a line under a page's last row stays at the bottom of that page
  const edge = screenPages({...long, playoff_line: 11}, 20).filter((p) => p.pool === "repasaz");
  assert.deepEqual(edge.map((p) => p.lines.map((l) => l.at)), [[11], []]);
  // 23 rows where 20 fit: 12 and 11, every row once
  const odd = screenPages({...STAGE, repasaz: rows(23, 11), playoff_line: 12}, 20).filter((p) => p.pool === "repasaz");
  assert.deepEqual(odd.map((p) => p.rows.length), [12, 11]);
  assert.deepEqual(odd.flatMap((p) => p.rows.map((r) => r.team_id)), rows(23, 11).map((r) => r.team_id));
  // three pages and more: 25 rows where 12 fit beside the line are 9, 8 and 8, the line after the 20th on page 3
  const three = screenPages({...STAGE, repasaz: rows(25, 11), playoff_line: 20}, 13).filter((p) => p.pool === "repasaz");
  assert.deepEqual(
    three.map((p) => [p.page, p.pages, p.from, p.rows.length, p.lines.map((l) => l.at)]),
    [
      [1, 3, 0, 9, []],
      [2, 3, 9, 8, []],
      [3, 3, 17, 8, [3]],
    ],
  );
  assert.deepEqual(three.flatMap((p) => p.rows.map((r) => r.team_id)), rows(25, 11).map((r) => r.team_id));
  // the fewest rows a screen shows (4): 13 rows are 4, 3, 3, 3 rather than 4, 4, 4, 1; beside a line (3 a page) 3, 3, 3, 2, 2
  const small = (line: number) => screenPages({...STAGE, repasaz: rows(13, 11), playoff_line: line}, 4).filter((p) => p.pool === "repasaz");
  assert.deepEqual(small(0).map((p) => p.rows.length), [4, 3, 3, 3]);
  assert.deepEqual(small(2).map((p) => p.rows.length), [3, 3, 3, 2, 2]);
  // the places go on from the page before: page 2 starts at 10, page 3 at 18
  assert.deepEqual(three.map((p) => screenPageRows(p).map((r) => r.rank)), [
    [1, 2, 3, 4, 5, 6, 7, 8, 9],
    [10, 11, 12, 13, 14, 15, 16, 17],
    [18, 19, 20, 21, 22, 23, 24, 25],
  ]);
});

test("without a repasaž, or with nobody in it yet, only Glavna turns (Poredak without a repasaž, with its playoff line)", () => {
  const plain = screenPages({...STAGE, repechage: false, drop_line: null, dropping_after: null, repasaz: [], from_glavna: 4}, 20);
  assert.deepEqual(plain.map((p) => [p.title, p.lines.map((l) => `${l.at} ${l.label}`)]), [["Poredak", ["4 U playoff idu prvih 4"]]]);
  assert.deepEqual(screenPages({...STAGE, repasaz: []}, 20).map((p) => p.title), ["Glavna"]);
});

test("every 10 s the next page, round and round; the bar shows how much of the 10 s has gone", () => {
  assert.equal(SCREEN_TURN_MS, 10_000);
  assert.deepEqual(screenPageAt(3, 0), {index: 0, progress: 0});
  assert.deepEqual(screenPageAt(3, 2_500), {index: 0, progress: 0.25});
  assert.deepEqual(screenPageAt(3, 10_000), {index: 1, progress: 0});
  assert.deepEqual(screenPageAt(3, 25_000), {index: 2, progress: 0.5});
  assert.deepEqual(screenPageAt(3, 30_000), {index: 0, progress: 0});
  // one page doesn't turn
  assert.deepEqual(screenPageAt(1, 25_000), {index: 0, progress: 0});
});

test("a pill picked shows its standings at once, for its full 10 s, and the turning goes on from there", () => {
  // Glavna on two pages, then Repasaž: Repasaž picked 4 s into Glavna's first page
  const pages = [{pool: "glavna"}, {pool: "glavna"}, {pool: "repasaz"}] as const;
  const now = 1_000_000;
  const startedAt = screenPick([...pages], "repasaz", now);
  assert.deepEqual(screenPageAt(pages.length, now - startedAt), {index: 2, progress: 0});
  assert.deepEqual(screenPageAt(pages.length, now + 9_999 - startedAt).index, 2);
  // 10 s later Glavna's first page again
  assert.deepEqual(screenPageAt(pages.length, now + 10_000 - startedAt), {index: 0, progress: 0});
  // Glavna picked: its first page, not the second it may have been on
  assert.deepEqual(screenPageAt(pages.length, now - screenPick([...pages], "glavna", now)), {index: 0, progress: 0});
});

// ---------- the playoff's tree ----------

const PLAYOFF: Pick<TournamentStage, "kolos"> = {
  kolos: [swiss(1), swiss(2), round(3, "1/4 finala", "1/4", 4, 3), round(4, "1/2 finala", "1/2", 2, 3), round(5, "Finale", "F", 2, 5, 3)],
};
const NAMES: Record<number, string> = {0: "Slobodna", 1: "Slavonci", 2: "Zagorci", 3: "Istrani", 4: "Trogirani", 5: "Bjelovarci", 6: "Varaždinci", 7: "Senjani", 8: "Purgeri"};
const table = (slot: number, name: string, t1: number, t2: number, w1: number, w2: number, open: boolean, game?: [number, number]): KoloTable => ({
  id: slot * 100 + t1,
  table_number: slot,
  smoking_table: false,
  team1_id: t1,
  team2_id: t2,
  team1: {team_name: NAMES[t1], photo_url: null},
  team2: {team_name: NAMES[t2], photo_url: null},
  team1_wins: w1,
  team2_wins: w2,
  active: true,
  open,
  ongoingMatches: game ? [{player_pair1_score: game[0], player_pair2_score: game[1]}] : [],
  matches: [],
  status: "PUBLISHED",
  playoff: {slot, name, best_of: name === "Za 3. mjesto" ? 3 : name === "Finale" ? 5 : 3},
});
const view = (number: number, tables: KoloTable[], published = true): KoloView => ({number, published, tables, started_at: null, ended_at: null});
const sides = (m: {top: {name: string; wins: number | null; points: number | null; won: boolean}; bottom: {name: string; wins: number | null; points: number | null; won: boolean}}) =>
  [m.top, m.bottom].map((s) => `${s.name}${s.wins != null ? ` ${s.wins}` : ""}${s.points != null ? ` (${s.points})` : ""}${s.won ? " ✓" : ""}`);

// the 1/4 finala being played: table 1 won by Slavonci, table 2's second game under way, table 3 not started, table 4
// won by Purgeri
const QUARTERS = view(3, [
  table(1, "1/4 finala", 1, 7, 2, 0, false),
  table(2, "1/4 finala", 6, 2, 1, 0, true, [312, 280]),
  table(3, "1/4 finala", 3, 5, 0, 0, true),
  table(4, "1/4 finala", 4, 8, 1, 2, false),
]);

test("the round being played shows its tables: games won, the game's points, the winner once a table is over", () => {
  const [q] = playoffBracket(PLAYOFF, [view(1, []), view(2, []), QUARTERS]);
  assert.equal(q.name, "1/4 finala");
  assert.equal(q.games, "do 2 pobjede");
  assert.equal(q.state, "live");
  assert.deepEqual(
    q.matches.map((m) => [m.slot, m.state, ...sides(m)]),
    [
      [1, "played", "Slavonci 2 ✓", "Senjani 0"],
      [2, "live", "Varaždinci 1 (312)", "Zagorci 0 (280)"],
      [3, "live", "Istrani 0", "Bjelovarci 0"],
      [4, "played", "Trogirani 1", "Purgeri 2 ✓"],
    ],
  );
});

test("the rounds to come: a team already through by name, else where it comes from; the final's round with the match for 3rd place", () => {
  const [, semis, final] = playoffBracket(PLAYOFF, [QUARTERS]);
  assert.equal(semis.state, "waiting");
  assert.deepEqual(
    semis.matches.map((m) => [m.state, ...sides(m)]),
    [
      ["waiting", "Slavonci", "Pobjednik stola 2"],
      ["waiting", "Pobjednik stola 3", "Purgeri"],
    ],
  );
  // two rounds ahead: by the round's pill
  assert.deepEqual(final.matches.map(sides), [["Pobjednik 1/2 · stol 1", "Pobjednik 1/2 · stol 2"]]);
  assert.deepEqual(final.third && sides(final.third), ["Poraženi 1/2 · stol 1", "Poraženi 1/2 · stol 2"]);
  assert.equal(final.third?.slot, 2);
  assert.deepEqual([final.games, final.third_games], ["do 3 pobjede", "do 2 pobjede"]);
  // nothing known: the next round's places are still "Pobjednik stola n"
  assert.equal(semis.matches[0].top.known, true);
  assert.equal(semis.matches[0].bottom.known, false);
});

test("the semi-finals played: the final and the match for 3rd place take their teams; a played final shows who won", () => {
  const semis = view(4, [table(1, "1/2 finala", 1, 6, 2, 1, false), table(2, "1/2 finala", 8, 3, 0, 2, false)]);
  const before = playoffBracket(PLAYOFF, [QUARTERS, semis])[2];
  assert.deepEqual(before.matches.map(sides), [["Slavonci", "Istrani"]]);
  assert.deepEqual(before.third && sides(before.third), ["Varaždinci", "Purgeri"]);

  const finals = view(5, [table(1, "Finale", 1, 3, 3, 1, false), table(2, "Za 3. mjesto", 6, 8, 1, 1, true, [120, 96])]);
  const [, played, last] = playoffBracket(PLAYOFF, [QUARTERS, semis, finals]);
  assert.equal(played.state, "played");
  assert.equal(last.state, "live");
  assert.deepEqual(last.matches.map(sides), [["Slavonci 3 ✓", "Istrani 1"]]);
  assert.deepEqual(last.third && [last.third.state, ...sides(last.third)], ["live", "Varaždinci 1 (120)", "Purgeri 1 (96)"]);
});

test("a free pass: the team without an opponent is through to the next round", () => {
  const firsts = view(3, [table(1, "1/4 finala", 1, 0, 0, 0, false), table(2, "1/4 finala", 6, 2, 2, 1, false)]);
  const [q, s] = playoffBracket(PLAYOFF, [firsts]);
  assert.deepEqual(sides(q.matches[0]), ["Slavonci ✓", "Slobodan prolaz"]);
  assert.deepEqual(sides(s.matches[0]), ["Slavonci", "Varaždinci"]);
});
