import assert from "node:assert/strict";
import {test} from "node:test";
import {playoffDefaults} from "@/app/_lib/tournamentFormat";
import {StageEntry} from "@/app/_lib/tournamentStages";
import {absentOf, droppedPlace, hiddenFromPlayers, stageEntriesOf, stageForPlayers, StageTableRow, stageView} from "@/app/_lib/tournamentStageView";

// Švicarac + playoff as the organizer's and the players' screens show it (DECISIONS 169): the Kolos' names and how many
// drop after each, the line in Glavna, the line in Repasaž, Prijave's line under a team and its Repasaž switch, the
// teams that dropped without a repasaž, and the final standings. 12 teams, 4 Kolos, playoff 4 with a repasaž: 4, 4 and
// 3 drop after Kolos 2, 3 and 4 (12 → 8 → 4 → 1), the playoff takes 1 from Glavna and 3 from Repasaž.

const T = {format: "SWISS_PLAYOFF" as const, playoff_size: 4, repechage: true, ...playoffDefaults(4), playoff_best_of: [3, 3], third_place_best_of: 1, rounds: 4, matches_per_round: 1};
const NO_REPASAZ = {...T, repechage: false};
const ids = Array.from({length: 12}, (_, i) => i + 1);
const entry = (id: number, over: Partial<StageEntry> = {}): StageEntry => ({teamId: id, name: `E${String(id).padStart(2, "0")}`, eliminatedKolo: null, repechageFrom: null, outAfter: null, ...over});

// a played Swiss table: the lower id wins, by a margin of the two ids (squared, so no two totals are level)
const swiss = (kolo: number, a: number, b: number, open = false): StageTableRow => ({
  kolo,
  team1Id: a,
  team2Id: b,
  team1Wins: open ? 0 : a < b ? 1 : 0,
  team2Wins: open ? 0 : a < b ? 0 : 1,
  open,
  started: true,
  diff: open ? 0 : (a < b ? 1 : -1) * (20 + Math.min(a, b) ** 2 + 2 * Math.max(a, b)),
  scored: true,
  matches: 1,
  slot: null,
});
const playoff = (kolo: number, slot: number, a: number, b: number, w1: number, w2: number, matches = 3, open = false): StageTableRow => ({
  kolo,
  team1Id: a,
  team2Id: b,
  team1Wins: w1,
  team2Wins: w2,
  open,
  started: true,
  diff: 0,
  scored: true,
  matches,
  slot,
});

const sortIds = (xs: number[]) => [...xs].sort((a, b) => a - b);
const k1 = [swiss(1, 1, 2), swiss(1, 3, 4), swiss(1, 5, 6), swiss(1, 7, 8), swiss(1, 9, 10), swiss(1, 11, 12)];
const k2 = [swiss(2, 1, 3), swiss(2, 5, 7), swiss(2, 9, 11), swiss(2, 2, 4), swiss(2, 6, 8), swiss(2, 10, 12)];

test("before Kolo 1 every Kolo has its name and pill, the drops by the plan, and the playoff's rounds their tables and games", () => {
  const v = stageView(T, ids.map((id) => entry(id)), [], 0, 12);
  assert.equal(v.koloCount, 6);
  assert.deepEqual(
    v.kolos.map((k) => [k.name, k.pill, k.drops, k.keep]),
    [
      ["Kolo 1", "1", null, null],
      ["Kolo 2", "2", 4, null],
      ["Kolo 3", "3", 4, null],
      ["Kolo 4", "4", 3, 1],
      ["1/2 finala", "1/2", null, null],
      ["Finale", "F", null, null],
    ]
  );
  // 1/2 finala: 2 tables of 3; Finale: the final (3) and the match for 3rd place (1)
  assert.deepEqual(v.kolos.slice(4).map((k) => [k.playoff, k.tables, k.bestOf, k.thirdBestOf]), [[true, 2, 3, null], [true, 2, 3, 1]]);
  assert.equal(v.dropLine, null);
  assert.deepEqual(v.unpaid, []);
  assert.equal(v.finalPlaces, null);
});

test("without a repasaž nobody drops: no counts, no line, no switch", () => {
  const v = stageView(NO_REPASAZ, ids.map((id) => entry(id)), [...k1, ...k2], 2, 12);
  assert.ok(v.kolos.every((k) => k.drops == null && k.keep == null));
  assert.equal(v.dropLine, null);
  assert.ok(v.teams.every((x) => x.repechage === "off"));
});

test("Kolo 2 still played: 4 are dropping (ispada 4), the line sits above them, and no switch is open yet", () => {
  const v = stageView(T, ids.map((id) => entry(id)), [...k1, ...k2.slice(0, 5), swiss(2, 10, 12, true)], 2, 12);
  const kolo2 = v.kolos[1];
  assert.deepEqual([kolo2.drops, kolo2.dropped], [4, false]);
  assert.equal(v.glavna.length, 12);
  assert.equal(v.dropLine, 8);
  assert.equal(v.droppingAfter, 2);
  assert.ok(v.teams.every((x) => x.repechage === "off"));
  assert.deepEqual(v.unpaid, []);
  // Kolo 3 can't be made yet, so there are no seats a draft could miss
  assert.equal(v.nextSeats, null);
  // the 4 under the line still play: not out yet, so the players see all 12 and the line above the 4 (DECISIONS 170)
  assert.ok(v.teams.every((x) => !x.final));
  assert.equal(hiddenFromPlayers(v).size, 0);
  const seen = stageForPlayers(v, v.glavna[0].id);
  assert.equal(seen.glavna.length, 12);
  assert.equal(seen.dropLine, 8);
});

test("Kolo 2 played to the end: the 4 below the line dropped (ispalo 4), their switch opens, and they are listed without a repasaž", () => {
  const v = stageView(T, ids.map((id) => entry(id)), [...k1, ...k2], 2, 12);
  assert.deepEqual([v.kolos[1].drops, v.kolos[1].dropped], [4, true]);
  const below = v.glavna.slice(v.dropLine!).map((r) => r.id);
  assert.equal(below.length, 4);
  for (const id of [4, 8, 12]) assert.ok(below.includes(id));
  for (const id of below) {
    const x = v.teams.find((y) => y.teamId === id)!;
    assert.deepEqual([x.stage, x.after, x.repechage], ["dropped", 2, "open"]);
  }
  for (const r of v.glavna.slice(0, v.dropLine!)) assert.equal(v.teams.find((y) => y.teamId === r.id)!.stage, "glavna");
  // Ispali bez repasaža: by place, all after Kolo 2
  assert.deepEqual(v.unpaid.map((u) => u.teamId), below);
  assert.ok(v.unpaid.every((u) => u.after === 2 && u.row != null));
  // the plan after it: 8 left, 4 and 3 to drop, 1 stays
  assert.deepEqual(v.kolos.slice(2, 4).map((k) => k.drops), [4, 3]);
  // Kolo 3 seats the 8 above the line, nobody of the 4 below (none paid)
  assert.deepEqual(sortIds(v.nextSeats!), sortIds(v.glavna.slice(0, v.dropLine!).map((r) => r.id)));
});

test("a team that paid plays Repasaž from Kolo 3: switch open until Kolo 3 is published, then locked; it leaves Ispali bez repasaža", () => {
  const base = stageView(T, ids.map((id) => entry(id)), [...k1, ...k2], 2, 12);
  const [paid] = base.unpaid.map((u) => u.teamId);
  const dropped = base.unpaid.map((u) => u.teamId);
  const es = ids.map((id) => entry(id, id === paid ? {repechageFrom: 3} : {}));
  const before = stageView(T, es, [...k1, ...k2], 2, 12);
  assert.deepEqual(before.teams.find((x) => x.teamId === paid), {teamId: paid, stage: "repasaz", after: null, from: 3, repechage: "open", seed: null, final: false});
  assert.ok(!before.unpaid.some((u) => u.teamId === paid));
  assert.deepEqual(before.repasaz.map((r) => r.id), [paid]);
  // Kolo 3 seats Glavna's 8 and the one that paid: a draft made before the payment is stale
  assert.deepEqual(sortIds(before.nextSeats!), sortIds([...base.nextSeats!, paid]));
  // Kolo 3 out: the drops are stored and the switch locks
  const stored = ids.map((id) => entry(id, {...(id === paid ? {repechageFrom: 3} : {}), ...(dropped.includes(id) ? {eliminatedKolo: 2} : {})}));
  const glavna3 = base.glavna.slice(0, 8).map((r) => r.id);
  const k3 = [swiss(3, glavna3[0], glavna3[1], true)];
  const after = stageView(T, stored, [...k1, ...k2, ...k3], 3, 12);
  assert.equal(after.teams.find((x) => x.teamId === paid)!.repechage, "locked");
  // the others who didn't pay: still open (a late payment plays from Kolo 4)
  for (const id of dropped.filter((x) => x !== paid)) assert.equal(after.teams.find((x) => x.teamId === id)!.repechage, "open");
});

test("a team that went home is Otišli after its last Kolo, never in Ispali bez repasaža, and not above the line", () => {
  // team 1 left after Kolo 2 (Odlazimo) from the top of Glavna: it is one of Kolo 2's drops, wherever it stands, and the
  // line stays above the last three, not above team 1
  const v = stageView(T, ids.map((id) => entry(id, id === 1 ? {outAfter: 2} : {})), [...k1, ...k2], 2, 12);
  assert.deepEqual(v.teams.find((x) => x.teamId === 1), {teamId: 1, stage: "gone", after: 2, from: null, repechage: "off", seed: null, final: true});
  assert.ok(!v.unpaid.some((u) => u.teamId === 1));
  assert.equal(v.unpaid.length, 3);
  assert.ok(v.glavna.findIndex((r) => r.id === 1) < 3);
  assert.equal(v.dropLine, 9);
});

test("the teams as the stages read them: a team not playing now left after its last Swiss table; one never seated after Kolo 0", () => {
  const rows = [1, 2, 3].map((id) => ({teamId: id, name: `E${id}`, eliminatedKolo: null, repechageFrom: null}));
  const tables = [swiss(1, 1, 2), swiss(2, 1, 2), swiss(5, 1, 2)];
  assert.deepEqual(
    stageEntriesOf(rows, tables, [1], 4).map((e) => [e.teamId, e.outAfter]),
    [[1, null], [2, 2], [3, 0]]
  );
});

test("the final standings: the final's winner 1st, its loser 2nd, the match for 3rd place, then Repasaž and the rest", () => {
  // after Kolo 4: Glavna kept 1, Repasaž's best 3 paid; the playoff 1–4 and 2–3, then the final and 3rd place
  const es = ids.map((id) => entry(id, id === 2 || id === 3 || id === 4 ? {eliminatedKolo: 2, repechageFrom: 3} : id > 4 ? {eliminatedKolo: 2} : {}));
  // the playoff's first round: seed 1 (team 1) – seed 4 (team 4), seed 2 (team 2) – seed 3 (team 3)
  const semis = [playoff(5, 1, 1, 4, 2, 1), playoff(5, 2, 2, 3, 0, 2)];
  const last = [playoff(6, 1, 1, 3, 1, 2), playoff(6, 2, 4, 2, 1, 0, 1)];
  const v = stageView(T, es, [...k1, ...k2, ...semis, ...last], 6, 12);
  assert.deepEqual(new Map(v.teams.filter((x) => x.seed != null).map((x) => [x.teamId, x.seed])), new Map([[1, 1], [4, 4], [2, 2], [3, 3]]));
  assert.deepEqual(v.finalPlaces!.slice(0, 4), [3, 1, 4, 2]);
  assert.equal(v.finalPlaces!.length, 12);
  // no switch opens in the playoff
  assert.ok(v.teams.every((x) => x.repechage !== "open"));
});

test("the teams of a table that didn't play it: Nedolazak's team that didn't come, both of a skipped table, none of a table played (DECISIONS 174)", () => {
  const x = {attendance: null as string | null, open: false, team1Id: 7, team2Id: 9, team1Wins: 2, team2Wins: 0};
  assert.deepEqual(absentOf({...x, attendance: "NO_SHOW"}), [9]);
  assert.deepEqual(absentOf({...x, attendance: "NO_SHOW", team1Wins: 0, team2Wins: 2}), [7]);
  assert.deepEqual(absentOf({...x, attendance: "SKIPPED", team1Wins: 0}), [7, 9]);
  assert.deepEqual(absentOf(x), []);
  assert.deepEqual(absentOf({...x, attendance: "PRESENT"}), []);
});

test("the final standings with a finalist that didn't come: 2nd, above the match for 3rd place; a finalist that played and went home keeps its place (DECISIONS 174)", () => {
  const es = ids.map((id) => entry(id, id === 2 || id === 3 || id === 4 ? {eliminatedKolo: 2, repechageFrom: 3} : id > 4 ? {eliminatedKolo: 2} : {}));
  const semis = [playoff(5, 1, 1, 4, 2, 1), playoff(5, 2, 2, 3, 0, 2)];
  // team 3 didn't come to the final: 1 won it 2 : 0 by Nedolazak; 4 beat 2 for 3rd place
  const noShow = [{...playoff(6, 1, 1, 3, 2, 0), absent: [3]}, playoff(6, 2, 4, 2, 1, 0, 1)];
  assert.deepEqual(stageView(T, es, [...k1, ...k2, ...semis, ...noShow], 6, 12).finalPlaces!.slice(0, 4), [1, 3, 4, 2]);
  // the final played (3 beat 1), then 1 went home (out of the tournament now): still 2nd
  const played = [playoff(6, 1, 1, 3, 1, 2), playoff(6, 2, 4, 2, 1, 0, 1)];
  const gone = es.map((e) => (e.teamId === 1 ? {...e, outAfter: 2} : e));
  assert.deepEqual(stageView(T, gone, [...k1, ...k2, ...semis, ...played], 6, 12).finalPlaces!.slice(0, 4), [3, 1, 4, 2]);
});

test("the tables' teams that didn't play reach the final standings: a 1/4 finala's team that didn't come is the last of that round's losers (DECISIONS 174)", () => {
  const T8 = {...NO_REPASAZ, playoff_size: 8, ...playoffDefaults(8), rounds: 2};
  const es = ids.map((id) => entry(id));
  const seeds = stageView(T8, es, [...k1, ...k2], 2, 12).nextSeats!;
  assert.equal(seeds.length, 8);
  const [a, b, c, d, e, f, g, h] = seeds;
  // the first team of every table wins: 1/4 finala, 1/2 finala, the final and the match for 3rd place
  const quarter = [playoff(3, 1, a, h, 2, 0), playoff(3, 2, d, e, 2, 0), playoff(3, 3, c, f, 2, 0), playoff(3, 4, b, g, 2, 0)];
  const rest = [playoff(4, 1, a, d, 2, 0), playoff(4, 2, c, b, 2, 0), playoff(5, 1, a, c, 2, 0), playoff(5, 2, d, b, 1, 0, 1)];
  const played = stageView(T8, es, [...k1, ...k2, ...quarter, ...rest], 5, 12).finalPlaces!;
  // the 1/4 finala's losers by seed: e (5th) first
  assert.deepEqual(played.slice(0, 8), [a, c, d, b, e, f, g, h]);
  // e didn't come to its table (Nedolazak): below f, g and h, who lost theirs at the table
  const noShow = quarter.map((x) => (x.team2Id === e ? {...x, absent: [e]} : x));
  assert.deepEqual(stageView(T8, es, [...k1, ...k2, ...noShow, ...rest], 5, 12).finalPlaces!.slice(0, 8), [a, c, d, b, f, g, h, e]);
});

test("the final not played yet: no final standings", () => {
  const es = ids.map((id) => entry(id));
  const semis = [playoff(5, 1, 1, 4, 2, 1), playoff(5, 2, 2, 3, 0, 2)];
  const last = [playoff(6, 1, 1, 3, 1, 1, 3, true), playoff(6, 2, 4, 2, 1, 0, 1)];
  assert.equal(stageView(T, es, [...k1, ...k2, ...semis, ...last], 6, 12).finalPlaces, null);
});

test("§11 B3: while it is played the players don't see the teams out without a repasaž; once the final standings are in, every team", () => {
  // after Kolo 2: the 4 below the line dropped, one of them paid; team 1 went home after Kolo 2
  const k2v = stageView(T, ids.map((id) => entry(id)), [...k1, ...k2], 2, 12);
  const below = k2v.glavna.slice(k2v.dropLine!).map((r) => r.id);
  const paid = below[0];
  const es = ids.map((id) => entry(id, id === paid ? {repechageFrom: 3} : id === 1 ? {outAfter: 2} : {}));
  const v = stageView(T, es, [...k1, ...k2], 2, 12);
  assert.deepEqual(sortIds(Array.from(hiddenFromPlayers(v))), sortIds([1, ...below.filter((x) => x !== paid && x !== 1)]));
  assert.ok(!hiddenFromPlayers(v).has(paid));
  // the final standings: nobody hidden
  assert.equal(hiddenFromPlayers({teams: v.teams, finalPlaces: ids}).size, 0);
});

test("the players' Glavna: the unpaid out of it are gone and the line closes the list; the viewer's own team stays under it with its place", () => {
  const all = stageView(T, ids.map((id) => entry(id)), [...k1, ...k2], 2, 12);
  const below = all.glavna.slice(all.dropLine!).map((r) => r.id);
  const paid = below[1];
  const v = stageView(T, ids.map((id) => entry(id, id === paid ? {repechageFrom: 3} : {})), [...k1, ...k2], 2, 12);
  // a player of a Glavna team: the 8 above the line, then the payer (in Glavna for Kolo 2); the line above the payer
  const seen = stageForPlayers(v, all.glavna[0].id);
  assert.deepEqual(seen.glavna.map((r) => r.id), [...all.glavna.slice(0, 8).map((r) => r.id), paid]);
  assert.equal(seen.dropLine, 8);
  assert.ok(!seen.teams.some((x) => below.includes(x.teamId) && x.teamId !== paid));
  // the viewer's team out without paying, the last of Glavna: it alone of the three under the line
  const mine = below.filter((x) => x !== paid).slice(-1)[0];
  const own = stageForPlayers(v, mine);
  assert.deepEqual(own.glavna.slice(8).map((r) => r.id).sort(), [paid, mine].sort());
  assert.equal(own.dropLine, 8);
  // its place when it dropped counts every team (12th of 12), not only those left in the list (10th)
  assert.equal(droppedPlace(v, mine), 12);
  assert.equal(droppedPlace(v, all.glavna[0].id), null);
  assert.equal(droppedPlace(v, paid), null);
  // nobody under the line paid: a Glavna player's list ends with the line (glavnaLine draws it there)
  const none = stageForPlayers(all, all.glavna[0].id);
  assert.deepEqual(none.glavna.map((r) => r.id), all.glavna.slice(0, 8).map((r) => r.id));
  assert.equal(none.dropLine, 8);
});
