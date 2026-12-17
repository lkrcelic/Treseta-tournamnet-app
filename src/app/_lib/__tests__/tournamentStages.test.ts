import assert from "node:assert/strict";
import {test} from "node:test";
import {BYE_TEAM_ID, isByeTeam} from "@/app/_lib/bye";
import {BYE_MATCH_POINTS} from "@/app/_lib/game/scoring";
import {KoloPair} from "@/app/_lib/matching/tournamentPairing";
import {TableResult} from "@/app/_lib/tournaments";
import {eliminationSchedule, playoffDefaults, playoffSplit, spreadDrops} from "@/app/_lib/tournamentFormat";
import {
  bracketOrder,
  dropPlan,
  dropsAfter,
  finalPlaces,
  firstPlayoffPairs,
  firstPlayoffTables,
  nextKoloName,
  nextPlayoffTables,
  nextSwissTables,
  playoffWinnerOf,
  seedsOfFirstRound,
  tableWinGames,
  tableKoloNames,
  koloCount,
  koloName,
  koloPill,
  koloStage,
  matchWinner,
  nextPlayoffPairs,
  playoffSeeds,
  playoffTable,
  PlayoffTable,
  rankStage,
  repechageSwitch,
  restOrder,
  stageKoloPairs,
  StageEntry,
  stageState,
  StageTournament,
  swissTeamsOf,
  tableOver,
  teamStage,
} from "@/app/_lib/tournamentStages";

// Švicarac + playoff while it is played (DECISIONS 160, FORMAT_TURNIRA_PLAN.md §5 and §10): who drops out of Glavna,
// who plays in Repasaž, the Kolo's pairs with both, the playoff's seeds and rounds, a match to the majority of its
// games, and the final standings

const T = (rounds: number, size: number, repechage = true): StageTournament => ({
  format: "SWISS_PLAYOFF",
  playoff_size: size,
  repechage,
  ...playoffDefaults(size),
  rounds,
});
const SWISS: StageTournament = {format: "SWISS", playoff_size: null, repechage: false, playoff_best_of: [], third_place_best_of: null, rounds: 7};

// a played table of one game: team1 won it when diff > 0
const table = (kolo: number, a: number, b: number, diff: number, open = false): TableResult => ({
  kolo,
  team1Id: a,
  team2Id: b,
  team1Wins: open ? 0 : diff > 0 ? 1 : 0,
  team2Wins: open ? 0 : diff > 0 ? 0 : 1,
  open,
  started: true,
  diff: open ? 0 : diff,
  scored: true,
  matches: 1,
});
const name = (id: number) => `T${String(id).padStart(3, "0")}`;
const entry = (id: number, over: Partial<StageEntry> = {}): StageEntry => ({teamId: id, name: name(id), eliminatedKolo: null, repechageFrom: null, outAfter: null, ...over});
const range = (from: number, to: number) => Array.from({length: to - from + 1}, (_, i) => from + i);
const sorted = (ids: number[]) => [...ids].sort((a, b) => a - b);

// ---------- the Kolos and their names ----------

test("playoff 16 after 9 Kolos: 13 Kolos, the 10th is 1/8 finala and the 13th the final with the match for 3rd place", () => {
  const t = T(9, 16);
  assert.equal(koloCount(t), 13);
  assert.deepEqual(range(1, 13).map((n) => koloName(t, n)), [...range(1, 9).map((n) => `Kolo ${n}`), "1/8 finala", "1/4 finala", "1/2 finala", "Finale"]);
  assert.deepEqual(range(8, 13).map((n) => koloPill(t, n)), ["8", "9", "1/8", "1/4", "1/2", "F"]);
  assert.deepEqual(koloStage(t, 10), {kind: "playoff", kolo: 10, round: 0, name: "1/8 finala", bestOf: 1, last: false});
  assert.deepEqual(playoffTable(t, 12, 1), {name: "1/2 finala", bestOf: 3});
  assert.deepEqual(playoffTable(t, 13, 1), {name: "Finale", bestOf: 5});
  assert.deepEqual(playoffTable(t, 13, 2), {name: "Za 3. mjesto", bestOf: 3});
  assert.equal(playoffTable(t, 9, 1), null);
});

test("a plain Švicarac has only its Swiss Kolos", () => {
  assert.equal(koloCount(SWISS), 7);
  assert.equal(koloName(SWISS, 7), "Kolo 7");
  assert.deepEqual(koloStage(SWISS, 7), {kind: "swiss", kolo: 7});
});

// ---------- a playoff match ----------

test("a playoff match is won by the majority of its games: 2 of 3, 3 of 5, the only one of 1", () => {
  assert.equal(matchWinner(2, 0, 3), 1);
  assert.equal(matchWinner(1, 1, 3), null);
  assert.equal(matchWinner(2, 3, 5), 2);
  assert.equal(matchWinner(2, 2, 5), null);
  assert.equal(matchWinner(1, 0, 1), 1);
});

test("a playoff table is over as soon as a team has the majority, a Swiss table when all its games are played", () => {
  assert.equal(tableOver({played: 2, matches: 3, majority: true, team1Wins: 2, team2Wins: 0}), true);
  assert.equal(tableOver({played: 2, matches: 3, majority: true, team1Wins: 1, team2Wins: 1}), false);
  assert.equal(tableOver({played: 1, matches: 2, majority: false, team1Wins: 1, team2Wins: 0}), false);
  // a Swiss table plays all its games, even past what would be a majority
  assert.equal(tableOver({played: 2, matches: 3, majority: false, team1Wins: 2, team2Wins: 0}), false);
  assert.equal(tableOver({played: 2, matches: 2, majority: false, team1Wins: 1, team2Wins: 1}), true);
});

// ---------- the plan of drops ----------

test("the plan made again after every Kolo played by it is the same plan", () => {
  for (const size of [4, 8, 16, 32]) {
    for (let teams = size; teams <= 64; teams++) {
      for (let rounds = 2; rounds <= 12; rounds++) {
        const {rows} = eliminationSchedule(teams, rounds, size);
        const keep = playoffSplit(size).fromA;
        for (let k = 2; k <= rounds; k++) {
          const again = dropPlan(rows[k - 1].playing, rounds - k + 1, keep);
          assert.deepEqual(again, rows.slice(k - 1).map((r) => r.drops), `${teams} teams, ${rounds} Kolos, playoff ${size}, after Kolo ${k - 1}`);
        }
      }
    }
  }
});

test("more teams out than planned: the drops left are made again from Glavna's size, even, the bigger first", () => {
  // 48 teams, 9 Kolos, playoff 16: after Kolo 3 eight dropped instead of six, so Kolo 4 starts with 34, not 36
  assert.deepEqual(dropPlan(34, 6, 4), [6, 6, 6, 4, 4, 4]);
  // one more than the plan with an even Glavna leaves it odd: the last drop is the odd one
  assert.deepEqual(dropPlan(35, 6, 4), [6, 6, 6, 4, 4, 5]);
  assert.deepEqual(spreadDrops(0, 3), [0, 0, 0]);
  // Glavna already at the playoff's quarter: nobody drops
  assert.deepEqual(dropPlan(3, 2, 4), [0, 0]);
});

// ---------- the standings and the line ----------

test("teams level on points, difference and head-to-head are one tie; a won meeting sets them apart", () => {
  const results = [table(1, 1, 2, 50), table(1, 3, 4, 50), table(1, 5, 6, 50)];
  const rows = rankStage([1, 2, 3, 4, 5, 6], new Map(range(1, 6).map((id) => [id, name(id)])), results);
  assert.deepEqual(rows.map((r) => r.id), [1, 3, 5, 2, 4, 6]);
  assert.equal(new Set(rows.slice(0, 3).map((r) => r.tie)).size, 1);
  assert.notEqual(rows[2].tie, rows[3].tie);
  // 1 and 3 both 2 points and +50, but 3 beat 1: apart by the head-to-head, 3 first though the name puts 1 first
  const met = rankStage([1, 3], new Map(), [table(1, 1, 2, 60), table(1, 3, 4, -10), table(2, 3, 1, 20), table(3, 1, 5, 10), table(3, 3, 6, 40)]);
  assert.deepEqual(met.map((r) => [r.id, r.totals.points, r.totals.difference]), [[3, 2, 50], [1, 2, 50]]);
  assert.notEqual(met[0].tie, met[1].tie);
});

const rows = (ties: number[]) => ties.map((tie, i) => ({id: i + 1, tie}));

test("the last teams drop out; a team that left in the Kolo is one of the drops", () => {
  assert.deepEqual(sorted(dropsAfter(rows([0, 1, 2, 3, 4, 5]), [], 2)), [5, 6]);
  assert.deepEqual(sorted(dropsAfter(rows([0, 1, 2, 3, 4, 5]), [3], 2)), [3, 6]);
  // more left than the plan drops: they all drop, nobody by the standings
  assert.deepEqual(sorted(dropsAfter(rows([0, 1, 2, 3, 4, 5]), [1, 2, 3], 2)), [1, 2, 3]);
});

test("a level pair on the line stays in Glavna, unless that leaves Glavna odd: then both drop", () => {
  // 7 in Glavna, 2 drop by the plan; 5th and 6th level: both staying leaves 6, so both stay and only the 7th drops
  assert.deepEqual(dropsAfter(rows([0, 1, 2, 3, 4, 4, 5]), [], 2), [7]);
  // 6 in Glavna, 2 drop; 4th and 5th level: staying would leave 5, so both drop and 3 are left
  assert.deepEqual(sorted(dropsAfter(rows([0, 1, 2, 3, 3, 4]), [], 2)), [4, 5, 6]);
});

test("a level block of three across the line is one block: it stays whole or drops whole", () => {
  // 3rd, 4th and 5th level, the line after the 4th: staying whole leaves 5, so all three drop with the 6th
  assert.deepEqual(sorted(dropsAfter(rows([0, 1, 2, 2, 2, 3]), [], 2)), [3, 4, 5, 6]);
  // 4th, 5th and 6th level, the line after the 4th: staying whole leaves 6, so nobody drops
  assert.deepEqual(dropsAfter(rows([0, 1, 2, 3, 3, 3]), [], 2), []);
});

test("after the last Kolo a level pair on the line always stays: Glavna plays no more, so being odd doesn't matter", () => {
  assert.deepEqual(dropsAfter(rows([0, 1, 2, 3, 3, 4]), [], 2, true), [6]);
  assert.deepEqual(sorted(dropsAfter(rows([0, 1, 2, 2, 2, 3]), [], 2, true)), [6]);
});

test("with a team gone in the Kolo the line looks at Glavna without it: a level pair that would leave it odd drops", () => {
  // 1 left; 2 drop by the plan, so one more by the standings; 5th and 6th level: Glavna would be 5, so both drop
  assert.deepEqual(sorted(dropsAfter(rows([0, 1, 2, 3, 4, 4]), [1], 2)), [1, 5, 6]);
});

// ---------- Glavna and Repasaž through a tournament ----------

// 8 teams, 3 Kolos, playoff 4 (1 from Glavna, 3 from Repasaž): 4 drop after Kolo 2, 3 after Kolo 3
const t8 = T(3, 4);
const kolo1 = [table(1, 1, 2, 80), table(1, 3, 4, 70), table(1, 5, 6, 60), table(1, 7, 8, 50)];
const kolo2 = [table(2, 1, 3, 40), table(2, 5, 7, 30), table(2, 2, 4, 20), table(2, 6, 8, 10)];
// after Kolo 2: 1 (2, +120), 5 (2, +90), 3 (1, +30), 7 (1, +20), 6 (1, -50), 2 (1, -60), 8 (0, -60), 4 (0, -90)

test("Kolo 1 drops nobody; after Kolo 2 the last four of Glavna drop, counted from the standings until Kolo 3 is out", () => {
  const entries = range(1, 8).map((id) => entry(id));
  const s = stageState(t8, entries, [...kolo1, ...kolo2], 2);
  assert.deepEqual(s.kolos.map((k) => k.drops.length), [0, 4]);
  assert.deepEqual(sorted(s.dropping), [2, 4, 6, 8]);
  assert.equal(s.kolos[1].frozen, false);
  assert.deepEqual(sorted(s.next!.glavna), [1, 3, 5, 7]);
  assert.deepEqual(s.next!.repasaz, []);
  assert.deepEqual(sorted(s.unpaid), [2, 4, 6, 8]);
  assert.deepEqual([s.fromGlavna, s.fromRepasaz], [1, 3]);
});

test("a level pair on Kolo 2's line that would leave Glavna odd drops whole: 5 drop and 3 are left", () => {
  // 6 beats 8 by 80: 6 and 7 are level (1 point, +20), never met, 4th and 5th; staying would leave Glavna 5
  const level2 = [table(2, 1, 3, 40), table(2, 5, 7, 30), table(2, 2, 4, 20), table(2, 6, 8, 80)];
  const s = stageState(t8, range(1, 8).map((id) => entry(id)), [...kolo1, ...level2], 2);
  assert.deepEqual(sorted(s.dropping), [2, 4, 6, 7, 8]);
  assert.deepEqual(sorted(s.next!.glavna), [1, 3, 5]);
});

test("while the Kolo is played the line follows the standings now, but nobody has dropped yet", () => {
  const live = [...kolo2.slice(0, 3), table(2, 6, 8, 0, true)];
  const s = stageState(t8, range(1, 8).map((id) => entry(id)), [...kolo1, ...live], 2);
  assert.equal(s.kolos[1].done, false);
  assert.equal(s.dropping.length, 4);
  assert.equal(s.next, null);
  assert.deepEqual(s.unpaid, []);
  assert.equal(repechageSwitch(teamStage(s, entry(2), 2)), "off");
});

test("a corrected result moves the line until the next Kolo is published; then the drops are stored and stay", () => {
  // 6 beat 8 by 100 instead of 10: 6 passes 7, so 7 drops instead of 6
  const corrected = [...kolo2.slice(0, 3), table(2, 6, 8, 100)];
  const before = stageState(t8, range(1, 8).map((id) => entry(id)), [...kolo1, ...corrected], 2);
  assert.deepEqual(sorted(before.dropping), [2, 4, 7, 8]);
  // Kolo 3 was published with the drops of the first standings stored
  const stored = range(1, 8).map((id) => entry(id, [2, 4, 6, 8].includes(id) ? {eliminatedKolo: 2} : {}));
  const after = stageState(t8, stored, [...kolo1, ...corrected, table(3, 1, 5, 10, true)], 3);
  assert.equal(after.kolos[1].frozen, true);
  assert.deepEqual(sorted(after.kolos[1].drops), [2, 4, 6, 8]);
  assert.deepEqual(sorted(after.kolos[2].glavna), [1, 3, 5, 7]);
});

test("a team that pays plays in Repasaž from the next Kolo; a payment for a team the correction kept in Glavna counts for nothing", () => {
  const paid = range(1, 8).map((id) => entry(id, [2, 6].includes(id) ? {repechageFrom: 3} : {}));
  const s = stageState(t8, paid, [...kolo1, ...kolo2], 2);
  assert.deepEqual(sorted(s.next!.repasaz), [2, 6]);
  assert.deepEqual(sorted(s.unpaid), [4, 8]);
  assert.deepEqual(teamStage(s, paid[1], 2), {kind: "repasaz", from: 3, locked: false});
  assert.equal(repechageSwitch(teamStage(s, paid[3], 2)), "open");
  assert.equal(repechageSwitch(teamStage(s, paid[0], 2)), "off");
  const corrected = stageState(t8, paid, [...kolo1, ...kolo2.slice(0, 3), table(2, 6, 8, 100)], 2);
  assert.deepEqual(corrected.next!.repasaz, [2]);
  assert.ok(corrected.next!.glavna.includes(6));
});

test("a team that leaves Glavna is one of that Kolo's drops; the standings drop one fewer", () => {
  const entries = range(1, 8).map((id) => entry(id, id === 5 ? {outAfter: 2} : {}));
  const s = stageState(t8, entries, [...kolo1, ...kolo2], 2);
  assert.deepEqual(sorted(s.dropping), [2, 4, 5, 8]);
  assert.deepEqual(sorted(s.next!.glavna), [1, 3, 6, 7]);
  assert.deepEqual(teamStage(s, entries[4], 2), {kind: "gone"});
  // gone: it can't buy a repasaž
  assert.ok(!s.unpaid.includes(5));
});

// Kolo 3: Glavna 1–5 and 3–7, Repasaž 6–2 (both paid from Kolo 3); after it 3 drop from Glavna and 1 is left
const kolo3 = [table(3, 1, 5, 10), table(3, 3, 7, 15), table(3, 6, 2, 5)];
const played3 = (over: Record<number, Partial<StageEntry>> = {}) =>
  range(1, 8).map((id) => entry(id, {...([2, 4, 6, 8].includes(id) ? {eliminatedKolo: 2} : {}), ...([2, 6].includes(id) ? {repechageFrom: 3} : {}), ...over[id]}));

test("after the last Kolo Glavna keeps the playoff's quarter; the last Kolo's drops who pay enter Repasaž's standings without playing", () => {
  const entries = played3({3: {repechageFrom: 4}, 5: {repechageFrom: 4}});
  const s = stageState(t8, entries, [...kolo1, ...kolo2, ...kolo3], 3);
  assert.equal(s.swissOver, true);
  assert.equal(s.next, null);
  assert.deepEqual(sorted(s.dropping), [3, 5, 7]);
  assert.deepEqual(s.kolos[2].repasaz.sort(), [2, 6]);
  // Repasaž carries Glavna's points and difference: 5 (2, +80), 3 (2, +45), 6 (2, -45), 2 (1, -65)
  assert.deepEqual(s.repasaz.map((r) => r.id), [5, 3, 6, 2]);
  assert.deepEqual(s.repasaz.map((r) => r.totals.points), [2, 2, 2, 1]);
  assert.deepEqual([s.fromGlavna, s.fromRepasaz], [1, 3]);
  assert.deepEqual(playoffSeeds(t8, s), [1, 5, 3, 6]);
  assert.deepEqual(sorted(s.unpaid), [4, 7, 8]);
  // the repasaž of the last Kolo's drops locks when the playoff's first round is published
  assert.deepEqual(teamStage(s, entries[4], 3), {kind: "repasaz", from: 4, locked: false});
  assert.deepEqual(teamStage(s, entries[4], 4), {kind: "repasaz", from: 4, locked: true});
  assert.equal(repechageSwitch(teamStage(s, entries[1], 3)), "locked");
});

test("a payment from before the team dropped counts for nothing: a correction kept it in Glavna, it drops later unpaid", () => {
  // 7 was paid for Kolo 3 while it looked like dropping after Kolo 2; it played Kolo 3 in Glavna and dropped after it
  const entries = played3({7: {repechageFrom: 3}});
  const s = stageState(t8, entries, [...kolo1, ...kolo2, ...kolo3], 3);
  assert.ok(s.dropping.includes(7));
  assert.ok(!s.repasaz.some((r) => r.id === 7));
  assert.ok(s.unpaid.includes(7));
  assert.deepEqual(teamStage(s, entries[6], 3), {kind: "dropped", after: 3, final: true});
});

test("a team that leaves Repasaž doesn't go to the playoff: the next one in Repasaž takes its place", () => {
  const s = stageState(t8, played3({3: {repechageFrom: 4}, 5: {repechageFrom: 4}, 6: {outAfter: 3}}), [...kolo1, ...kolo2, ...kolo3], 3);
  assert.deepEqual(playoffSeeds(t8, s), [1, 5, 3, 2]);
});

test("too few paid: the playoff's empty places are free passes for the best seeds", () => {
  const s = stageState(t8, played3(), [...kolo1, ...kolo2, ...kolo3], 3);
  assert.deepEqual(playoffSeeds(t8, s), [1, 6, 2]);
  assert.deepEqual(firstPlayoffPairs([1, 6, 2], 4), [
    {slot: 1, team1: 1, team2: null},
    {slot: 2, team1: 6, team2: 2},
  ]);
});

test("the playoff's seeds wait until the Swiss is played to the end", () => {
  const s = stageState(t8, range(1, 8).map((id) => entry(id)), [...kolo1, ...kolo2], 2);
  assert.equal(playoffSeeds(t8, s), null);
  const live = stageState(t8, played3(), [...kolo1, ...kolo2, ...kolo3.slice(0, 2), table(3, 6, 2, 0, true)], 3);
  assert.equal(playoffSeeds(t8, live), null);
});

test("the playoff's tables don't count in Glavna or Repasaž", () => {
  const entries = played3({3: {repechageFrom: 4, eliminatedKolo: 3}, 5: {repechageFrom: 4, eliminatedKolo: 3}, 7: {eliminatedKolo: 3}});
  const swiss = [...kolo1, ...kolo2, ...kolo3];
  const before = stageState(t8, entries, swiss, 4);
  const after = stageState(t8, entries, [...swiss, table(4, 1, 6, -300), table(4, 5, 3, -200)], 4);
  assert.deepEqual(after.repasaz.map((r) => [r.id, r.totals.points, r.totals.difference]), before.repasaz.map((r) => [r.id, r.totals.points, r.totals.difference]));
  assert.deepEqual(after.all.map((r) => [r.id, r.totals.points]), before.all.map((r) => [r.id, r.totals.points]));
});

test("a level pair on the last Kolo's line stays (playoff 4): Glavna gives two to the playoff and Repasaž the other two", () => {
  // Kolo 3: 1 beats 7 by 10 and 5 beats 3 by 40, so 1 and 5 are level (3 points, +130) and never met
  const level3 = [table(3, 1, 7, 10), table(3, 5, 3, 40), table(3, 6, 2, 5)];
  const s = stageState(t8, played3(), [...kolo1, ...kolo2, ...level3], 3);
  assert.deepEqual(sorted(s.dropping), [3, 7]);
  assert.deepEqual([s.fromGlavna, s.fromRepasaz], [2, 2]);
  assert.deepEqual(playoffSeeds(t8, s), [1, 5, 6, 2]);
});

test("a level pair on the last Kolo's line stays even when that leaves Glavna odd (playoff 8): 3 from Glavna, 5 from Repasaž", () => {
  // playoff 8 keeps 2 in Glavna: 4 drop after Kolo 2 (as with playoff 4), 2 after Kolo 3. Kolo 3: 1 beats 5 by 40 and
  // 3 beats 7 by 20, so 3 and 5 are level (2 points, +50), never met, across the line after the 2nd
  const t = T(3, 8);
  const level3 = [table(3, 1, 5, 40), table(3, 3, 7, 20), table(3, 6, 2, 5)];
  const s = stageState(t, played3(), [...kolo1, ...kolo2, ...level3], 3);
  assert.deepEqual(s.dropping, [7]);
  assert.deepEqual([s.fromGlavna, s.fromRepasaz], [3, 5]);
  assert.deepEqual(playoffSeeds(t, s), [1, 3, 5, 6, 2]);
});

test("a team in Repasaž that leaves plays no more Kolos there", () => {
  // 4 Kolos, playoff 8 (2 from Glavna): 2 drop after Kolos 2, 3 and 4. After Kolo 2: 8 and 4, both pay for Kolo 3
  const t = T(4, 8);
  const k3 = [table(3, 1, 5, 10), table(3, 3, 7, 15), table(3, 6, 2, 5), table(3, 8, 4, 5)];
  const paid = (over: Record<number, Partial<StageEntry>> = {}) =>
    range(1, 8).map((id) => entry(id, {...([4, 8].includes(id) ? {eliminatedKolo: 2, repechageFrom: 3} : {}), ...over[id]}));
  const s3 = stageState(t, paid({4: {outAfter: 3}}), [...kolo1, ...kolo2, ...k3], 3);
  assert.deepEqual(sorted(s3.kolos[2].repasaz), [4, 8]);
  assert.deepEqual(s3.next!.repasaz, [8]);
  assert.ok(!s3.repasaz.some((r) => r.id === 4));
  // Kolo 4 is out (7 and 2 dropped after Kolo 3, unpaid): 4 isn't in Repasaž's Kolo 4
  const s4 = stageState(t, paid({4: {outAfter: 3}, 7: {eliminatedKolo: 3}, 2: {eliminatedKolo: 3}}), [...kolo1, ...kolo2, ...k3, table(4, 1, 5, 0, true)], 4);
  assert.deepEqual(s4.kolos[3].repasaz, [8]);
});

test("without a repasaž nobody drops: the first of the Swiss go to the playoff", () => {
  const t = T(3, 4, false);
  const s = stageState(t, range(1, 8).map((id) => entry(id)), [...kolo1, ...kolo2, table(3, 1, 5, 10), table(3, 3, 7, 15), table(3, 6, 2, 5), table(3, 4, 8, 5)], 3);
  assert.deepEqual(s.kolos.map((k) => k.drops.length), [0, 0, 0]);
  // 1 (3 points), 5 (2, +80), 3 (2, +45), 6 (2, -45); 7 has 1
  assert.deepEqual(playoffSeeds(t, s), [1, 5, 3, 6]);
  assert.equal(s.fromRepasaz, 0);
});

// ---------- the Kolo's pairs ----------

const team = (id: number, points: number, opponents: number[] = []) => ({id, points, difference: 0, opponents});

test("Glavna odd: its last team plays Repasaž's best one it hasn't met, so Glavna gets no bye", () => {
  const glavna = [team(1, 5), team(2, 4), team(3, 3), team(4, 2), team(5, 1, [11])];
  const repasaz = [team(11, 3, [5]), team(12, 2), team(13, 1)];
  const {pairs, mixed, repeats} = stageKoloPairs(glavna, repasaz);
  assert.deepEqual(mixed, [5, 12]);
  assert.deepEqual(pairs, [[1, 2], [3, 4], [5, 12], [11, 13]] as KoloPair[]);
  assert.deepEqual(repeats, []);
});

test("Glavna's last met everyone in Repasaž: it plays Repasaž's first, and that table is a repeat", () => {
  const glavna = [team(1, 5), team(2, 4), team(3, 3), team(4, 2), team(5, 1, [11, 12, 13])];
  const repasaz = [team(11, 3, [5]), team(12, 2, [5]), team(13, 1, [5])];
  const {pairs, mixed, repeats} = stageKoloPairs(glavna, repasaz);
  assert.deepEqual(mixed, [5, 11]);
  assert.deepEqual(pairs, [[1, 2], [3, 4], [5, 11], [12, 13]] as KoloPair[]);
  assert.deepEqual(repeats, [[5, 11]] as KoloPair[]);
});

test("Glavna odd with nobody in Repasaž: the bye goes to Glavna's last; an odd Repasaž gets the bye itself", () => {
  const glavna5 = [team(1, 5), team(2, 4), team(3, 3), team(4, 2), team(5, 1)];
  assert.deepEqual(stageKoloPairs(glavna5, []).pairs.at(-1), [5, BYE_TEAM_ID]);
  const glavna4 = glavna5.slice(0, 4);
  const {pairs, mixed} = stageKoloPairs(glavna4, [team(11, 3), team(12, 2), team(13, 1)]);
  assert.equal(mixed, null);
  assert.deepEqual(pairs, [[1, 2], [3, 4], [11, 12], [13, BYE_TEAM_ID]] as KoloPair[]);
});

// A whole Swiss played by stageState and stageKoloPairs, the lower id always winning, every team that drops paying
// (or none): the Kolos as the plan says, Glavna never with a bye while Repasaž has teams
function playSwiss(t: StageTournament, teams: number, {pays = true, leave = new Map<number, number>()} = {}) {
  const entries = range(1, teams).map((id) => entry(id, leave.has(id) ? {outAfter: leave.get(id)} : {}));
  const byId = new Map(entries.map((e) => [e.teamId, e]));
  const names = new Map(entries.map((e) => [e.teamId, e.name]));
  const results: TableResult[] = [];
  const play = (k: number, pairs: KoloPair[]) =>
    results.push(...pairs.map(([a, b]) => (isByeTeam(b) ? {...table(k, a, b, BYE_MATCH_POINTS), team1Wins: 1} : table(k, a, b, a < b ? 100 + b : -(100 + a)))));
  const kolo1: KoloPair[] = [];
  for (let id = 1; id + 1 <= teams; id += 2) kolo1.push([id, id + 1]);
  if (teams % 2 === 1) kolo1.push([teams, BYE_TEAM_ID]);
  play(1, kolo1);
  for (let k = 2; k <= t.rounds; k++) {
    const before = stageState(t, entries, results, k - 1);
    const drops = before.kolos[k - 2].drops;
    // publishing Kolo k stores the drops of Kolo k-1; the teams that pay play from Kolo k
    for (const id of drops) {
      byId.get(id)!.eliminatedKolo = k - 1;
      if (pays && !leave.has(id)) byId.get(id)!.repechageFrom = k;
    }
    const s = stageState(t, entries, results, k - 1);
    const swiss = results.filter((r) => r.kolo <= t.rounds);
    const g = swissTeamsOf(rankStage(s.next!.glavna, names, swiss), swiss);
    const r = swissTeamsOf(rankStage(s.next!.repasaz, names, swiss), swiss);
    play(k, stageKoloPairs(g, r).pairs);
  }
  // the playoff's first round is published: the last Kolo's drops are stored, and they pay
  const end = stageState(t, entries, results, t.rounds);
  for (const id of end.dropping) {
    byId.get(id)!.eliminatedKolo = t.rounds;
    if (pays && !leave.has(id)) byId.get(id)!.repechageFrom = t.rounds + 1;
  }
  return {entries, results, state: stageState(t, entries, results, t.rounds + 1)};
}

test("48 teams, 9 Kolos, playoff 16, everyone pays: six 6s and two 4s drop, 4 go on from Glavna and 12 from Repasaž", () => {
  const t = T(9, 16);
  const {state, results} = playSwiss(t, 48);
  assert.deepEqual(state.kolos.map((k) => k.drops.length), [0, 6, 6, 6, 6, 6, 6, 4, 4]);
  assert.deepEqual(state.kolos.map((k) => k.glavna.length), [48, 48, 42, 36, 30, 24, 18, 12, 8]);
  assert.deepEqual(state.kolos.map((k) => k.repasaz.length), [0, 0, 6, 12, 18, 24, 30, 36, 40]);
  assert.equal(state.repasaz.length, 44);
  const seeds = playoffSeeds(t, state)!;
  assert.equal(seeds.length, 16);
  assert.deepEqual(sorted(seeds.slice(0, 4)), sorted(state.glavna.filter((r) => !state.dropping.includes(r.id)).map((r) => r.id)));
  assert.deepEqual(seeds.slice(4), state.repasaz.slice(0, 12).map((r) => r.id));
  assert.ok(!results.some((r) => isByeTeam(r.team2Id)));
});

test("47 teams: nobody in Repasaž yet, Kolo 2's bye goes to Glavna; from Kolo 3 Glavna's last plays Repasaž and the bye is Repasaž's", () => {
  const t = T(9, 16);
  const {state, results} = playSwiss(t, 47);
  // the plan is 0, 6, 6, 6, 6, 6, 4, 4, 5; a Kolo drops other than its plan (made again from Glavna's size) only for a
  // level block on the line, and Glavna ends with the playoff's quarter (no level block on the last Kolo's line here)
  const names = new Map(range(1, 47).map((id) => [id, name(id)]));
  assert.deepEqual(state.kolos.slice(0, 4).map((k) => k.planned), [0, 6, 6, 6]);
  for (const k of state.kolos) {
    if (k.drops.length === k.planned) continue;
    const ranked = rankStage(k.glavna, names, results.filter((r) => r.kolo <= k.kolo));
    const cut = ranked.length - k.planned;
    assert.equal(ranked[cut - 1].tie, ranked[cut].tie, `Kolo ${k.kolo}: off the plan only for a level block on the line`);
  }
  assert.equal(state.kolos.reduce((n, k) => n + k.drops.length, 0), 43);
  assert.equal(state.glavna.length - state.dropping.length, 4);
  for (const k of state.kolos.slice(1)) {
    const bye = results.find((r) => r.kolo === k.kolo && isByeTeam(r.team2Id));
    const mixed = results.filter((r) => r.kolo === k.kolo && k.glavna.includes(r.team1Id) !== k.glavna.includes(r.team2Id) && !isByeTeam(r.team2Id));
    if (k.repasaz.length === 0) {
      assert.ok(bye && k.glavna.includes(bye.team1Id), `Kolo ${k.kolo}: the bye is Glavna's`);
      assert.equal(mixed.length, 0);
    } else {
      assert.equal(mixed.length, k.glavna.length % 2, `Kolo ${k.kolo}: one table of both while Glavna is odd`);
      assert.ok(!bye || !k.glavna.includes(bye.team1Id), `Kolo ${k.kolo}: no bye in Glavna`);
    }
  }
  assert.equal(playoffSeeds(t, state)!.length, 16);
});

test("eight teams leave Glavna in Kolo 3, two more than drop: the rest of the plan is made again and Glavna still ends with 4", () => {
  const t = T(9, 16);
  // the 8 best teams of Glavna leave after Kolo 3
  const {state} = playSwiss(t, 48, {leave: new Map(range(1, 8).map((id) => [id, 3]))});
  assert.deepEqual(state.kolos.map((k) => k.drops.length), [0, 6, 8, 6, 6, 6, 4, 4, 4]);
  assert.equal(state.glavna.length - state.dropping.length, 4);
});

// ---------- the playoff ----------

const pairsOf = (size: number) => {
  const order = bracketOrder(size);
  return range(0, size / 2 - 1).map((i) => [order[2 * i], order[2 * i + 1]].sort((a, b) => a - b));
};

test("the playoff's places: 1–16, 8–9, 5–12, 4–13, 3–14, 6–11, 7–10, 2–15, so 1 and 2 meet only in the final", () => {
  assert.deepEqual(pairsOf(16), [[1, 16], [8, 9], [5, 12], [4, 13], [3, 14], [6, 11], [7, 10], [2, 15]]);
  assert.deepEqual(pairsOf(8), [[1, 8], [4, 5], [3, 6], [2, 7]]);
  assert.deepEqual(pairsOf(4), [[1, 4], [2, 3]]);
  for (const size of [4, 8, 16, 32]) {
    const order = bracketOrder(size);
    assert.ok(order.slice(0, size / 2).includes(1) && order.slice(size / 2).includes(2), `playoff ${size}: 1 and 2 in different halves`);
    // every first-round pair adds up to size + 1: the best plays the worst
    for (const [a, b] of pairsOf(size)) assert.equal(a + b, size + 1);
  }
});

test("13 teams for playoff 16: seeds 1–3 get a free pass", () => {
  const seeds = range(101, 113);
  const pairs = firstPlayoffPairs(seeds, 16);
  assert.deepEqual(pairs.filter((p) => p.team2 == null).map((p) => p.team1).sort(), [101, 102, 103]);
  assert.deepEqual(pairs[0], {slot: 1, team1: 101, team2: null});
  assert.deepEqual(pairs[3], {slot: 4, team1: 104, team2: 113});
});

test("the next round: the winners of places 1 and 2 meet, of 3 and 4…; into the final round the semi-finals' losers come for 3rd place", () => {
  const seed = new Map([[1, 1], [2, 2], [3, 3], [4, 4], [5, 5], [6, 6], [7, 7], [8, 8]]);
  const quarters = [
    {slot: 1, winner: 8, loser: 1},
    {slot: 2, winner: 4, loser: 5},
    {slot: 3, winner: 3, loser: 6},
    {slot: 4, winner: 2, loser: null},
  ];
  assert.deepEqual(nextPlayoffPairs(quarters, 4, seed), [
    {slot: 1, team1: 4, team2: 8},
    {slot: 2, team1: 2, team2: 3},
  ]);
  const semis = [
    {slot: 1, winner: 8, loser: 4},
    {slot: 2, winner: 3, loser: 2},
  ];
  assert.deepEqual(nextPlayoffPairs(semis, 2, seed), [
    {slot: 1, team1: 3, team2: 8},
    {slot: 2, team1: 2, team2: 4},
  ]);
});

test("final standings: the final, the match for 3rd place, the quarter-finals' losers by seed, then the rest", () => {
  const t = T(3, 8);
  const tables: PlayoffTable[] = [
    {kolo: 4, slot: 1, team1: 1, team2: 8, winner: 1},
    {kolo: 4, slot: 2, team1: 4, team2: 5, winner: 5},
    {kolo: 4, slot: 3, team1: 3, team2: 6, winner: 3},
    {kolo: 4, slot: 4, team1: 2, team2: 7, winner: 7},
    {kolo: 5, slot: 1, team1: 1, team2: 5, winner: 5},
    {kolo: 5, slot: 2, team1: 3, team2: 7, winner: 3},
    {kolo: 6, slot: 1, team1: 3, team2: 5, winner: 3},
    {kolo: 6, slot: 2, team1: 1, team2: 7, winner: null},
  ];
  const seeds = range(1, 8);
  assert.equal(finalPlaces(t, tables, seeds, [20, 21]), null);
  tables[7].winner = 1;
  assert.deepEqual(finalPlaces(t, tables, seeds, [20, 21]), [3, 5, 1, 7, 2, 4, 6, 8, 20, 21]);
});

test("a table's Kolo and the next one in words, for Jesu li … za stolom? (DECISIONS 174): a playoff round by its name, the playoff after the last Swiss Kolo (a team there may not be in it), nothing after the last", () => {
  const t = T(2, 4);
  assert.deepEqual(tableKoloNames(t, 1, 3), {name: "Kolo 1", next: "Kolo 2"});
  // after the last Swiss Kolo the playoff is made from the standings: "Čekate playoff", not a round it may not play
  assert.deepEqual(tableKoloNames(t, 2, 1), {name: "Kolo 2", next: "playoff"});
  assert.equal(nextKoloName(t, 2), "playoff");
  assert.equal(nextKoloName(t, 3), "Finale");
  assert.equal(nextKoloName(t, 4), null);
  assert.deepEqual(tableKoloNames(t, 3, 2), {name: "1/2 finala", next: "Finale"});
  assert.deepEqual(tableKoloNames(t, 4, 1), {name: "Finale", next: null});
  assert.deepEqual(tableKoloNames(t, 4, 2), {name: "Za 3. mjesto", next: null});
  // plain Švicarac: its Kolos, nothing after the last
  assert.deepEqual(tableKoloNames(SWISS, 6, 2), {name: "Kolo 6", next: "Kolo 7"});
  assert.deepEqual(tableKoloNames(SWISS, 7, 2), {name: "Kolo 7", next: null});
});

test("a team out of the tournament (no-show, Isključi) isn't seated in the next playoff round: its opponent there goes on alone (DECISIONS 174)", () => {
  const t = T(2, 4);
  const seeds = new Map([[1, 1], [2, 2], [3, 3], [4, 4]]);
  // 1/2 finala: 1 beat 4; at table 2 team 3 didn't come, so 2 won by Ne, nisu došli and 3 is out
  const semis = [
    {slot: 1, team1: 1, team2: 4, team1Wins: 1, team2Wins: 0, matches: 1, decided: true},
    {slot: 2, team1: 2, team2: 3, team1Wins: 1, team2Wins: 0, matches: 1, decided: true},
  ];
  const pairs = (out: number[]) => nextPlayoffTables(t, 4, semis, seeds, BYE_TEAM_ID, new Set(out))!.map((x) => [x.slot, x.team1, x.team2]);
  // the final as always; Za 3. mjesto: 4 alone, a free pass, not against the team that didn't come
  assert.deepEqual(pairs([3]), [[1, 1, 2], [2, 4, BYE_TEAM_ID]]);
  // a winner the organizer took out after its 1/2 finala: the other finalist alone
  assert.deepEqual(pairs([2]), [[1, 1, BYE_TEAM_ID], [2, 3, 4]]);
  // nobody out: as before
  assert.deepEqual(pairs([]), [[1, 1, 2], [2, 3, 4]]);
});

test("final standings with a team out of the playoff before its last round: right after the match for 3rd place, never left out (DECISIONS 174)", () => {
  const t = T(2, 4);
  const tables: PlayoffTable[] = [
    {kolo: 3, slot: 1, team1: 1, team2: 4, winner: 1},
    {kolo: 3, slot: 2, team1: 2, team2: 3, winner: 2, absent: [3]},
    {kolo: 4, slot: 1, team1: 1, team2: 2, winner: 2},
    {kolo: 4, slot: 2, team1: 4, team2: BYE_TEAM_ID, winner: 4},
  ];
  assert.deepEqual(finalPlaces(t, tables, [1, 2, 3, 4], [5, 6, 7, 8]), [2, 1, 4, 3, 5, 6, 7, 8]);
  // a 1/2 finala skipped (both teams out): the final is a free pass, both are placed after the match for 3rd place
  const skipped: PlayoffTable[] = [
    {kolo: 3, slot: 1, team1: 1, team2: 4, winner: 1},
    {kolo: 3, slot: 2, team1: 2, team2: 3, winner: null, absent: [2, 3]},
    {kolo: 4, slot: 1, team1: 1, team2: BYE_TEAM_ID, winner: 1},
    {kolo: 4, slot: 2, team1: 4, team2: BYE_TEAM_ID, winner: 4},
  ];
  assert.deepEqual(finalPlaces(t, skipped, [1, 2, 3, 4], [5, 6]), [1, 4, 2, 3, 5, 6]);
});

test("final standings: before the last round a team that didn't play its table never ranks above a team that played that round; a finalist that didn't come to the final is 2nd; one that played and went home keeps its place (DECISIONS 174)", () => {
  // playoff 8: seed 3 doesn't come to its 1/4 finala, so 6 goes on; 3 is below 5, 7 and 8, who lost theirs at the table
  const t8 = T(2, 8);
  const quarter: PlayoffTable[] = [
    {kolo: 3, slot: 1, team1: 1, team2: 8, winner: 1},
    {kolo: 3, slot: 2, team1: 4, team2: 5, winner: 4},
    {kolo: 3, slot: 3, team1: 3, team2: 6, winner: 6, absent: [3]},
    {kolo: 3, slot: 4, team1: 2, team2: 7, winner: 2},
    {kolo: 4, slot: 1, team1: 1, team2: 4, winner: 1},
    {kolo: 4, slot: 2, team1: 6, team2: 2, winner: 2},
    {kolo: 5, slot: 1, team1: 1, team2: 2, winner: 1},
    {kolo: 5, slot: 2, team1: 4, team2: 6, winner: 4},
  ];
  assert.deepEqual(finalPlaces(t8, quarter, range(1, 8), [9]), [1, 2, 4, 6, 5, 7, 8, 3, 9]);
  // all played at the table: the 1/4 finala's losers by seed
  const played = quarter.map((x) => ({...x, absent: undefined}));
  assert.deepEqual(finalPlaces(t8, played, range(1, 8), [9]), [1, 2, 4, 6, 3, 5, 7, 8, 9]);
  // a finalist that doesn't come to the final stays 2nd, above the match for 3rd place (the user, 17.12.)
  const t = T(2, 4);
  const final: PlayoffTable[] = [
    {kolo: 3, slot: 1, team1: 1, team2: 4, winner: 1},
    {kolo: 3, slot: 2, team1: 2, team2: 3, winner: 2},
    {kolo: 4, slot: 1, team1: 1, team2: 2, winner: 1, absent: [2]},
    {kolo: 4, slot: 2, team1: 4, team2: 3, winner: 3},
  ];
  assert.deepEqual(finalPlaces(t, final, [1, 2, 3, 4], [5]), [1, 2, 3, 4, 5]);
  // the same when the seed 1 is the one that doesn't come
  const otherAway = final.map((x) => (x.kolo === 4 && x.slot === 1 ? {...x, winner: 2, absent: [1]} : x));
  assert.deepEqual(finalPlaces(t, otherAway, [1, 2, 3, 4], [5]), [2, 1, 3, 4, 5]);
  // the final played: its loser 2nd, whatever it does afterwards
  const finalPlayed = final.map((x) => ({...x, absent: undefined}));
  assert.deepEqual(finalPlaces(t, finalPlayed, [1, 2, 3, 4], [5]), [1, 2, 3, 4, 5]);
});

test("a finalist taken out before the final (not seated, the other's free pass) is still 2nd; a 1/2 finala's loser taken out before the match for 3rd place is 4th (DECISIONS 174)", () => {
  const t = T(2, 4);
  const semis: PlayoffTable[] = [
    {kolo: 3, slot: 1, team1: 1, team2: 4, winner: 1},
    {kolo: 3, slot: 2, team1: 2, team2: 3, winner: 2},
  ];
  // 2 won its 1/2 finala and was taken out: the final is 1's free pass, and 2 is never left out of the standings
  const freePass: PlayoffTable[] = [...semis, {kolo: 4, slot: 1, team1: 1, team2: BYE_TEAM_ID, winner: 1}, {kolo: 4, slot: 2, team1: 4, team2: 3, winner: 3}];
  assert.deepEqual(finalPlaces(t, freePass, [1, 2, 3, 4], [5]), [1, 2, 3, 4, 5]);
  // 3 lost its 1/2 finala and was taken out: 4 is 3rd by its free pass
  const thirdAlone: PlayoffTable[] = [...semis, {kolo: 4, slot: 1, team1: 1, team2: 2, winner: 1}, {kolo: 4, slot: 2, team1: 4, team2: BYE_TEAM_ID, winner: 4}];
  assert.deepEqual(finalPlaces(t, thirdAlone, [1, 2, 3, 4], [5]), [1, 2, 4, 3, 5]);
});

test("playoff 16: after the semi-finals the quarter-finals' losers come before the 1/8 finals' losers", () => {
  const t = T(3, 16);
  // the better seed wins every match
  const round = (kolo: number, pairs: [number, number][]): PlayoffTable[] => pairs.map(([a, b], i) => ({kolo, slot: i + 1, team1: a, team2: b, winner: Math.min(a, b)}));
  const tables = [
    ...round(4, [[1, 16], [8, 9], [5, 12], [4, 13], [3, 14], [6, 11], [7, 10], [2, 15]]),
    ...round(5, [[1, 8], [4, 5], [3, 6], [2, 7]]),
    ...round(6, [[1, 4], [2, 3]]),
    ...round(7, [[1, 2], [3, 4]]),
  ];
  assert.deepEqual(finalPlaces(t, tables, range(1, 16), []), range(1, 16));
});

test("out of the playoff: Repasaž's other teams, then the teams dropped without one, the later the higher, the ones gone last", () => {
  // the playoff's first round is out: the last Kolo's drops are stored. 8 bought its repasaž late, for the playoff
  const entries = played3({3: {repechageFrom: 4, eliminatedKolo: 3}, 5: {repechageFrom: 4, eliminatedKolo: 3}, 7: {eliminatedKolo: 3}, 8: {repechageFrom: 4}});
  const s = stageState(t8, entries, [...kolo1, ...kolo2, ...kolo3], 4);
  const seeds = playoffSeeds(t8, s)!;
  assert.deepEqual(seeds, [1, 5, 3, 6]);
  // Repasaž's 2 (1 point) and 8 (0) are out of the playoff; 7 dropped after Kolo 3 and 4 after Kolo 2, unpaid
  assert.deepEqual(restOrder(s, seeds, entries), [2, 8, 7, 4]);
  // 7 left after the last Kolo instead: the teams gone come last
  const gone = entries.map((e) => (e.teamId === 7 ? {...e, outAfter: 3} : e));
  assert.deepEqual(restOrder(stageState(t8, gone, [...kolo1, ...kolo2, ...kolo3], 4), seeds, gone), [2, 8, 4, 7]);
});

// ---------- the next Kolo's tables (DECISIONS 168) ----------

test("a table with the bye is won by as many games as win it: a playoff table's majority, every game of a Swiss one", () => {
  assert.equal(tableWinGames({matches: 5, majority: true}), 3);
  assert.equal(tableWinGames({matches: 3, majority: true}), 2);
  assert.equal(tableWinGames({matches: 1, majority: true}), 1);
  assert.equal(tableWinGames({matches: 2, majority: false}), 2);
});

test("who goes on from a playoff table: the majority's team, a free pass's team, nobody from a skipped or open one", () => {
  const x = (team1: number, team2: number, w1: number, w2: number, matches = 3) => ({slot: 1, team1, team2, team1Wins: w1, team2Wins: w2, matches});
  assert.equal(playoffWinnerOf(x(1, 2, 2, 1)), 1);
  assert.equal(playoffWinnerOf(x(1, 2, 0, 2)), 2);
  assert.equal(playoffWinnerOf(x(1, BYE_TEAM_ID, 2, 0)), 1);
  assert.equal(playoffWinnerOf(x(BYE_TEAM_ID, 4, 0, 2)), 4);
  // skipped (both out): no wins
  assert.equal(playoffWinnerOf(x(1, 2, 0, 0)), null);
  assert.equal(playoffWinnerOf(x(1, 2, 1, 1)), null);
});

test("the playoff's first round: places 1–4 and 2–3 (playoff 4), team1 the better seed, matches of the round, numbered by place", () => {
  const t = {...T(3, 4), playoff_best_of: [3, 5], third_place_best_of: 1};
  assert.deepEqual(firstPlayoffTables(t, [11, 12, 13, 14], BYE_TEAM_ID), [
    {team1: 11, team2: 14, slot: 1, matches: 3, majority: true},
    {team1: 12, team2: 13, slot: 2, matches: 3, majority: true},
  ]);
});

test("a missing seed is a free pass: the best seeds play the bye, and two empty places make no table", () => {
  const t = {...T(3, 8), playoff_best_of: [1, 3, 5], third_place_best_of: 1};
  // 5 teams for 8 places: seeds 1–3 pass; places 1–8, 4–5, 3–6, 2–7
  const tables = firstPlayoffTables(t, [21, 22, 23, 24, 25], BYE_TEAM_ID);
  assert.deepEqual(
    tables.map((x) => [x.slot, x.team1, x.team2]),
    [[1, 21, BYE_TEAM_ID], [2, 24, 25], [3, 23, BYE_TEAM_ID], [4, 22, BYE_TEAM_ID]]
  );
  // only 1 team for playoff 4's two places: one table with the bye, the other place empty
  assert.deepEqual(firstPlayoffTables(T(3, 4), [31], BYE_TEAM_ID).map((x) => [x.slot, x.team1, x.team2]), [[1, 31, BYE_TEAM_ID]]);
});

test("each team's seed comes from its first-round place, the better seed being team1", () => {
  const seeds = seedsOfFirstRound([{slot: 1, team1: 11, team2: 18}, {slot: 2, team1: 14, team2: 15}, {slot: 3, team1: 13, team2: 16}, {slot: 4, team1: 12, team2: BYE_TEAM_ID}], 8);
  assert.deepEqual(Array.from(seeds.entries()).sort((a, b) => a[1] - b[1]), [[11, 1], [12, 2], [13, 3], [14, 4], [15, 5], [16, 6], [18, 8]]);
});

test("the next round: winners of places 1 and 2 meet at 1, the better seed first; semi-finals give the final (1) and 3rd place (2) with its games", () => {
  const t = {...T(3, 8), playoff_best_of: [3, 3, 5], third_place_best_of: 1};
  const seeds = new Map([[11, 1], [18, 8], [14, 4], [15, 5], [13, 3], [16, 6], [12, 2], [17, 7]]);
  const done = (slot: number, team1: number, team2: number, w1: number, w2: number) => ({slot, team1, team2, team1Wins: w1, team2Wins: w2, matches: 3, decided: true});
  // 1/4 finala: 11 beat 18, 15 beat 14 (an upset), 13 beat 16, 12 beat 17
  const semis = nextPlayoffTables(t, 5, [done(1, 11, 18, 2, 0), done(2, 14, 15, 1, 2), done(3, 13, 16, 2, 1), done(4, 12, 17, 2, 0)], seeds, BYE_TEAM_ID)!;
  assert.deepEqual(semis.map((x) => [x.slot, x.team1, x.team2, x.matches]), [[1, 11, 15, 3], [2, 12, 13, 3]]);
  // 1/2 finala: 15 beat 11, 12 beat 13 → Finale 12 (seed 2) – 15 (seed 5); 3rd place 11 – 13
  const last = nextPlayoffTables(t, 6, [done(1, 11, 15, 1, 2), done(2, 12, 13, 2, 0)], seeds, BYE_TEAM_ID)!;
  assert.deepEqual(last.map((x) => [x.slot, x.team1, x.team2, x.matches]), [[1, 12, 15, 5], [2, 11, 13, 1]]);
});

test("the next round waits while a table of the round before isn't decided; a skipped table sends nobody on (a free pass)", () => {
  const t = {...T(3, 4), playoff_best_of: [3, 3], third_place_best_of: 1};
  const seeds = new Map([[1, 1], [4, 4], [2, 2], [3, 3]]);
  const x = (slot: number, team1: number, team2: number, w1: number, w2: number, decided = true) => ({slot, team1, team2, team1Wins: w1, team2Wins: w2, matches: 3, decided});
  assert.equal(nextPlayoffTables(t, 5, [x(1, 1, 4, 2, 0), x(2, 2, 3, 1, 1, false)], seeds, BYE_TEAM_ID), null);
  // table 2 skipped (both teams out): 1 plays the final against the bye, and 4 is alone in the match for 3rd place
  const last = nextPlayoffTables(t, 5, [x(1, 1, 4, 2, 0), x(2, 2, 3, 0, 0)], seeds, BYE_TEAM_ID)!;
  assert.deepEqual(last.map((y) => [y.slot, y.team1, y.team2]), [[1, 1, BYE_TEAM_ID], [2, 4, BYE_TEAM_ID]]);
});

test("the next Swiss Kolo's tables pair Glavna and Repasaž each by its standings, with the Swiss games", () => {
  const t = {...T(3, 4), matches_per_round: 2};
  const entries = range(1, 6).map((id) => entry(id));
  // after Kolo 1: 1, 3, 5 won; Glavna 1, 2, 3, 4 and Repasaž 5, 6 (as if they had dropped and paid). Glavna's
  // standings 1, 3, 4 (lost by 40), 2 (lost by 50): 1–3 and 4–2, the better placed team first
  const results = [table(1, 1, 2, 50), table(1, 3, 4, 40), table(1, 5, 6, 30)];
  const {tables, mixed} = nextSwissTables(t, entries, results, {glavna: [1, 2, 3, 4], repasaz: [5, 6]});
  assert.equal(mixed, null);
  assert.deepEqual(tables.map((x) => [x.team1, x.team2, x.matches, x.majority, x.slot]), [[1, 3, 2, false, null], [4, 2, 2, false, null], [5, 6, 2, false, null]]);
});
