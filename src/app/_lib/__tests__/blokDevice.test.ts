import assert from "node:assert/strict";
import {test} from "node:test";
import {
  addHand,
  deviceGameView,
  deviceResultView,
  deviceSummary,
  editHand,
  finishGame,
  GAME_NOT_OVER,
  GAME_OVER,
  newMiVi,
  nextGame,
  openGame,
  parseDeviceMiVi,
  restartGame,
} from "@/app/_lib/blok/device";
import {type BlokHandInput, NO_CUSTOM_NA_PROLAZ} from "@/app/_lib/blok/rules";

// A guest's Mi · Vi on the phone (Bela's answer 8): hands follow the league's rules (Treseta's: 11 a hand, zvanja 3 and
// 4, section 10), a partija ends at the target with Završi partiju, Restart starts the partija again from 0 : 0, and a
// copy read back from the phone is checked again

const T0 = new Date("2026-11-30T18:00:00Z");
const NONE = {3: 0, 4: 0};
// 11 : 0 and a three for Mi: 14
const win: BlokHandInput = {gamePoints: [11, 0], zvanja: [{3: 1, 4: 0}, {...NONE}], custom: false, dosta: null};

function playTo31() {
  let s = newMiVi(31, true, T0);
  for (let i = 0; i < 3; i++) s = addHand(s, win, T0);
  return s;
}

test("hands add up and the partija can be finished once a side reaches the target", () => {
  const s = playTo31();
  assert.deepEqual(deviceSummary(s).open?.score, [42, 0]);
  assert.throws(() => addHand(s, win), new RegExp(GAME_OVER));
  const done = finishGame(s, T0);
  assert.equal(openGame(done), null);
  assert.deepEqual(deviceSummary(done).wins, [1, 0]);
  assert.deepEqual(deviceSummary(done).points, [42, 0]);
});

test("Završi partiju refuses a partija nobody has won yet", () => {
  assert.throws(() => finishGame(addHand(newMiVi(41, true, T0), win)), new RegExp(GAME_NOT_OVER));
});

test("a hand is corrected in place, and a wrong hand is refused", () => {
  const s = editHand(playTo31(), 1, {gamePoints: [4, 7], zvanja: [{...NONE}, {...NONE}], custom: false, dosta: null});
  assert.deepEqual(deviceSummary(s).open?.score, [14 + 4 + 14, 7]);
  assert.throws(() => addHand(s, {...win, gamePoints: [7, 5]}), /11/);
});

test("Restart starts the partija again from 0 : 0 and keeps the serija's tally", () => {
  let s = nextGame(finishGame(playTo31(), T0), T0);
  s = addHand(s, win);
  s = restartGame(s);
  assert.equal(openGame(s)?.hands.length, 0);
  assert.deepEqual(deviceSummary(s).wins, [1, 0]);
  // an empty partija isn't an unfinished one on Blok's home
  assert.equal(deviceSummary(s).open, null);
});

test("a copy read back from the phone is checked again; a broken one is dropped", () => {
  const s = finishGame(playTo31(), T0);
  assert.deepEqual(parseDeviceMiVi(JSON.parse(JSON.stringify(s))), s);
  assert.equal(parseDeviceMiVi({...s, target: 501}), null);
  const forged = {...s, games: [{...s.games[0], hands: [{...win, gamePoints: [12, 0]}]}]};
  assert.equal(parseDeviceMiVi(forged), null);
  // a partija claimed finished that nobody won
  const early = {...s, games: [{...s.games[0], hands: [win]}]};
  assert.equal(parseDeviceMiVi(early), null);
  assert.equal(parseDeviceMiVi("x"), null);
});

test("a guest's scorepad shows the open partija, the serija's tally and the finished partije's stats, and no public link", () => {
  const lose: BlokHandInput = {gamePoints: [0, 11], zvanja: [{...NONE}, {3: 0, 4: 1}], custom: false, dosta: null};
  const s = addHand(nextGame(finishGame(playTo31(), T0), T0), lose, T0);
  const v = deviceGameView(s);
  assert.deepEqual(v.score, [0, 15]);
  assert.equal(v.winner, null);
  assert.deepEqual(v.hands.map((h) => h.id), [0]);
  assert.deepEqual(v.series.tally, [1, 0]);
  // Ukupno: only the finished partija (three hands with a three for Mi), not the open one's four
  assert.deepEqual([v.series.stats[0].zvanja, v.series.stats[1].zvanja], [9, 0]);
  assert.deepEqual([v.stats[0].zvanja, v.stats[1].zvanja], [0, 4]);
  // a guest's Mi · Vi has no copy on the server: Podijeli offers no Poveznica
  assert.equal(v.publicId, null);
  assert.equal(v.series.publicId, null);
  assert.deepEqual(v.series.sides.map((x) => x.name), ["Mi", "Vi"]);
});

// Treseta's own: "s ovim dosta" on a guest's phone follows the league's rule, standing only with the custom hand that
// reaches the target
test("a \"s ovim dosta\" that doesn't reach the target is refused, and one that does wins the partija", () => {
  const s = addHand(addHand(newMiVi(41, true, T0), win, T0), win, T0); // 28 : 0
  assert.throws(() => addHand(s, {gamePoints: [10, 0], zvanja: [{...NONE}, {...NONE}], custom: true, dosta: 1}), /mora s tom igrom doći do 41/);
  const called = addHand(s, {gamePoints: [13, 2], zvanja: [{...NONE}, {...NONE}], custom: true, dosta: 1}, T0);
  assert.deepEqual(deviceSummary(called).open?.score, [41, 2]);
  assert.deepEqual(deviceSummary(finishGame(called, T0)).wins, [1, 0]);
  // a correction that takes the caller's points away leaves the call short: refused, as a new hand is
  assert.throws(() => editHand(called, 0, {...win, gamePoints: [0, 11], zvanja: [{...NONE}, {...NONE}]}), /mora s tom igrom doći do 41/);
});

test("a copy read back from the phone with a \"s ovim dosta\" short of the target is dropped", () => {
  const s = newMiVi(41, true, T0);
  const forged = {...s, games: [{...s.games[0], hands: [{gamePoints: [5, 0], zvanja: [{...NONE}, {...NONE}], custom: true, dosta: 1}]}]};
  assert.equal(parseDeviceMiVi(JSON.parse(JSON.stringify(forged))), null);
});

test("Blok's row opens a guest's last finished partija as its win screen, also after Nova partija started the next", () => {
  // Vi takes 11 with a four
  const lose: BlokHandInput = {gamePoints: [0, 11], zvanja: [{...NONE}, {3: 0, 4: 1}], custom: false, dosta: null};
  // nothing finished yet: no win screen
  assert.equal(deviceResultView(playTo31()), null);
  const finished = finishGame(playTo31(), T0);
  // the next partija started and played a little: the win screen is still the finished one's
  const s = addHand(nextGame(finished, T0), lose, T0);
  const v = deviceResultView(s)!;
  assert.equal(v.winner, 1);
  assert.deepEqual(v.score, [42, 0]);
  assert.equal(v.finishedAt, T0.toISOString());
  assert.deepEqual(v.hands.map((h) => h.totals), [
    [14, 0],
    [14, 0],
    [14, 0],
  ]);
  assert.deepEqual([v.stats[0].zvanja, v.stats[1].zvanja], [9, 0]);
  assert.deepEqual(v.series.tally, [1, 0]);
  assert.deepEqual(v.series.points, [42, 0]);
  // right after Završi partiju it is the same as the scorepad's own win screen
  assert.deepEqual(deviceResultView(finished), deviceGameView(finished));
});

// Treseta: a guest's serija keeps its Kraj partije (the user 20.12.)
test("a guest's serija na prolaz plays one more hand at a level score, is won with more points short of a raised target, and refuses a custom hand, also as a correction; an older copy reads back as \"s ovim dosta\"", () => {
  const mi: BlokHandInput = {gamePoints: [11, 0], zvanja: [{...NONE}, {...NONE}], custom: false, dosta: null};
  const vi: BlokHandInput = {gamePoints: [0, 11], zvanja: [{...NONE}, {...NONE}], custom: false, dosta: null};
  let s = newMiVi(31, false, T0, 1, Math.random, "NA_PROLAZ");
  assert.equal(deviceGameView(s).series.matchEnd, "NA_PROLAZ");
  const split = (a: number): BlokHandInput => ({gamePoints: [a, 11 - a], zvanja: [{...NONE}, {...NONE}], custom: false, dosta: null});
  for (const h of [mi, vi, mi, vi, split(6), split(5)]) s = addHand(s, h, T0);
  // 33 : 33 past 31: not over yet
  assert.throws(() => finishGame(s, T0), new RegExp(GAME_NOT_OVER));
  const custom: BlokHandInput = {gamePoints: [20, 5], zvanja: [{...NONE}, {...NONE}], custom: true, dosta: null};
  assert.throws(() => addHand(s, custom, T0), new RegExp(NO_CUSTOM_NA_PROLAZ.slice(0, 20)));
  assert.throws(() => editHand(s, 0, custom, T0), new RegExp(NO_CUSTOM_NA_PROLAZ.slice(0, 20)));
  // 39 : 38 wins na prolaz ("s ovim dosta" the target is 41 by now, and nobody has won)
  s = finishGame(addHand(s, split(6), T0), T0);
  assert.equal(s.games[0].winner, 1);
  // kept on the phone and read back the same, the win too; a copy from before Kraj partije is "s ovim dosta"
  const back = parseDeviceMiVi(JSON.parse(JSON.stringify(s)));
  assert.deepEqual([back?.matchEnd, back?.games[0].winner], ["NA_PROLAZ", 1]);
  const older: Record<string, unknown> = {...newMiVi(41, true, T0)};
  delete older.matchEnd;
  assert.equal(parseDeviceMiVi(older)?.matchEnd, "S_OVIM_DOSTA");
});
