import assert from "node:assert/strict";
import {test} from "node:test";
import {
  addZvanje,
  askDosta,
  canAdd,
  clearPoints,
  clearZvanja,
  entryOf,
  entryPreview,
  entryToSave,
  type HandEntry,
  newEntry,
  pickSide,
  setKaput,
  toggleCustom,
  typeDigit,
  zvanjaCounts,
} from "@/app/_lib/blok/entry";
import {NO_CUSTOM_NA_PROLAZ} from "@/app/_lib/blok/rules";

// Upis igre in Trešeta blok (one screen): the keypad types for the picked side and gives the other the rest of 11, as
// the league's hand entry does; Ručno types each side on its own and has no zvanja; zvanja 3 and 4 by count, as far as
// the cards allow (BELA_SYNC.md · Game rules)

const NONE = {3: 0, 4: 0};
const typed = (e: HandEntry, digits: string) => digits.split("").reduce((x, d) => typeDigit(x, Number(d)), e);

test("a digit makes the picked side's points and the other side gets the rest of 11", () => {
  const e = typed(newEntry(1), "7");
  assert.deepEqual(e.gamePoints, [7, 4]);
  // picking the other side starts a new number there
  assert.deepEqual(typed(pickSide(e, 2), "9").gamePoints, [2, 9]);
  // two digits make 11, and anything over 11 isn't taken
  assert.deepEqual(typed(newEntry(2), "11").gamePoints, [0, 11]);
  assert.deepEqual(typed(newEntry(1), "12").gamePoints, [1, 10]);
});

test("Ručno types each side on its own, up to 99, and leaves the other side as it is", () => {
  let e = typed(toggleCustom(newEntry(1)), "12");
  assert.deepEqual(e.gamePoints, [12, 0]);
  e = typed(pickSide(e, 2), "3");
  assert.deepEqual(e.gamePoints, [12, 3]);
  assert.deepEqual(typed(toggleCustom(newEntry(1)), "100").gamePoints, [10, 0]);
});

test("X clears the points, and the digits work again", () => {
  const e = clearPoints(typed(newEntry(1), "7"));
  assert.deepEqual(e.gamePoints, [0, 0]);
  assert.equal(e.fresh, true);
  assert.deepEqual(typeDigit(e, 5).gamePoints, [5, 6]);
});

test("zvanja go to the picked side by count; Obriši zvanja clears only that side", () => {
  let e = addZvanje(addZvanje(newEntry(1), 3, true), 4, true);
  e = addZvanje(pickSide(e, 2), 4, true);
  assert.deepEqual(zvanjaCounts(e, 1), {3: 1, 4: 1});
  assert.deepEqual(zvanjaCounts(e, 2), {3: 0, 4: 1});
  e = clearZvanja(e);
  assert.deepEqual(e.zvanja, [{3: 1, 4: 1}, {...NONE}]);
});

test("a zvanje the cards don't allow isn't taken, and a serija without zvanja takes none", () => {
  // one team with three fours has no room for a three
  let e = addZvanje(addZvanje(addZvanje(newEntry(1), 4, true), 4, true), 4, true);
  assert.equal(canAdd(e, 3, true), false);
  e = addZvanje(e, 3, true);
  assert.deepEqual(zvanjaCounts(e, 1), {3: 0, 4: 3});
  assert.deepEqual(zvanjaCounts(addZvanje(newEntry(1), 3, false), 1), NONE);
  assert.equal(canAdd(newEntry(1), 3, false), false);
});

test("Ručno has no zvanja: switching it on drops them, and the buttons don't add any", () => {
  const withZvanja = addZvanje(typed(newEntry(1), "7"), 3, true);
  const custom = toggleCustom(withZvanja);
  assert.equal(custom.custom, true);
  assert.deepEqual(custom.zvanja, [{...NONE}, {...NONE}]);
  assert.deepEqual(zvanjaCounts(addZvanje(custom, 3, true), 1), NONE);
});

test("Spremi asks for the points and keeps the league's rules; \"s ovim dosta\" goes only on a custom hand", () => {
  assert.deepEqual(entryToSave(newEntry(1), true), {error: "Upiši bodove igre."});
  assert.deepEqual(entryToSave(typed(newEntry(1), "7"), true), {hand: {gamePoints: [7, 4], zvanja: [{...NONE}, {...NONE}], custom: false, dosta: null}});
  // a hand of 11 doesn't carry a call, a custom one does
  assert.deepEqual(entryToSave(typed(newEntry(1), "7"), true, 1), {hand: {gamePoints: [7, 4], zvanja: [{...NONE}, {...NONE}], custom: false, dosta: null}});
  const custom = typed(pickSide(typed(toggleCustom(newEntry(1)), "12"), 2), "3");
  assert.deepEqual(entryToSave(custom, true, 1), {hand: {gamePoints: [12, 3], zvanja: [{...NONE}, {...NONE}], custom: true, dosta: 1}});
  // a saved hand opened again keeps everything, and a serija without zvanja still refuses them
  const opened = entryOf({gamePoints: [7, 4], zvanja: [{3: 1, 4: 0}, {...NONE}], custom: false, dosta: null}, 1);
  assert.deepEqual(entryToSave(opened, false), {error: "Ova serija se igra bez zvanja."});
});

test("the Σ line shows each side's points and zvanja, what Spremi saves", () => {
  const e = addZvanje(addZvanje(typed(newEntry(1), "7"), 3, true), 4, true);
  assert.deepEqual(entryPreview(e), {sums: [14, 4]});
});

test("after Spremi \"s ovim dosta\" is asked about the sides a custom hand took to the target; a correction counts the hands before it", () => {
  const hand = (points: [number, number], custom = true) => ({gamePoints: points, zvanja: [{...NONE}, {...NONE}] as [typeof NONE, typeof NONE], custom, dosta: null});
  const played = [hand([30, 20]), hand([5, 6])]; // 35 : 26, to 41
  // a new custom hand of 6 : 15 takes both to 41
  assert.deepEqual(askDosta(played, null, hand([6, 15]), 41), [1, 2]);
  // a hand of 11 isn't custom: no question
  assert.deepEqual(askDosta(played, null, hand([11, 0], false), 41), []);
  // correcting the second hand: only the first counts (30 : 20), so 10 : 21 takes Vi alone to 41
  assert.deepEqual(askDosta(played, 1, hand([10, 21]), 41), [2]);
  // correcting the first: nothing before it, 45 : 3 takes Mi there
  assert.deepEqual(askDosta(played, 0, hand([45, 3]), 41), [1]);
});


// Treseta: a serija "na prolaz" has Kaput in Ručno's place (the user 20.12., as a tournament table "na prolaz")
test("Kaput gives the picked side 11 : 0 as a normal hand and keeps the zvanja typed; na prolaz refuses a custom hand and asks no \"s ovim dosta\"", () => {
  let e = addZvanje(pickSide(newEntry(1), 2), 3, true);
  e = setKaput(typed(e, "4"));
  assert.deepEqual([e.gamePoints, e.custom, zvanjaCounts(e, 2)[3]], [[0, 11], false, 1]);
  const saved = entryToSave(e, true, null, "NA_PROLAZ");
  assert.ok("hand" in saved);
  // Kaput after Ručno is a normal hand again
  assert.equal(setKaput(toggleCustom(newEntry(1))).custom, false);
  assert.deepEqual(entryToSave(typed(toggleCustom(newEntry(1)), "12"), true, null, "NA_PROLAZ"), {error: NO_CUSTOM_NA_PROLAZ});
  assert.deepEqual(askDosta([], null, {gamePoints: [45, 0], zvanja: [{...NONE}, {...NONE}], custom: true, dosta: null}, 41, "NA_PROLAZ"), []);
});
