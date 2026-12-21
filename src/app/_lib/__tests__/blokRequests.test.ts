import assert from "node:assert/strict";
import {test} from "node:test";
import {parseDealing, parseHandAdd, parseNewSeries, parseSaying, parseSettings} from "@/app/_interfaces/blok";

// What Trešeta blok's routes take from a phone: a saying of 1–80 characters, a target of 31, 41 or 51, a hand with two
// sides' points and zvanja (counts of 3 and 4); anything else is refused before it reaches the rules

test("an izreka has 1 to 80 characters, without the spaces around it", () => {
  assert.equal(parseSaying({text: "x".repeat(80), suit: "KOPE", showUsername: true}).text.length, 80);
  assert.equal(parseSaying({text: "  Tko ne napne, taj ne zna.  ", suit: "SPADE", showUsername: false}).text, "Tko ne napne, taj ne zna.");
  assert.throws(() => parseSaying({text: "x".repeat(81), suit: "KOPE", showUsername: true}), /najviše 80 znakova/);
  assert.throws(() => parseSaying({text: "   ", suit: "KOPE", showUsername: true}), /Upiši izreku/);
  // a suit of Treseta's cards only (Bela's HERC isn't one)
  assert.throws(() => parseSaying({text: "Trešeta", suit: "HERC", showUsername: true}));
});

test("a serija is played to 31, 41 or 51", () => {
  // (Tko miješa: the serija's direction of the deal comes with its settings, udesno when the request has none)
  // (Treseta's Kraj partije too: "s ovim dosta" when the request has none)
  assert.deepEqual(parseSettings({target: 51, declarations: false}), {target: 51, declarations: false, matchEnd: "S_OVIM_DOSTA", dealDir: 1});
  assert.throws(() => parseSettings({target: 1001, declarations: true}), /31, 41 ili 51/);
});

test("a serija is dealt udesno or ulijevo, and Tko miješa picks one of the four seats", () => {
  assert.deepEqual(parseSettings({target: 41, declarations: true, dealDir: -1}), {target: 41, declarations: true, matchEnd: "S_OVIM_DOSTA", dealDir: -1});
  assert.throws(() => parseSettings({target: 41, declarations: true, dealDir: 2}));
  assert.deepEqual(parseDealing({dealer: 3, dealDir: 1}), {dealer: 3, dealDir: 1});
  assert.throws(() => parseDealing({dealer: 4, dealDir: 1}));
  assert.throws(() => parseDealing({dealer: 0}));
  // a new team serija too: udesno when the request has none
  const series = {team1Id: 1, team2Id: 2, target: 41, declarations: true, players: [[1, 2], [3, 4]]};
  assert.equal(parseNewSeries(series).dealDir, 1);
  assert.equal(parseNewSeries({...series, dealDir: -1}).dealDir, -1);
  assert.throws(() => parseNewSeries({...series, dealDir: 0}));
});

// Treseta: a serija's Kraj partije, as a tournament's
test("a serija ends \"s ovim dosta\" or \"na prolaz\": s ovim dosta when the request has none, and nothing else", () => {
  assert.equal(parseSettings({target: 41, declarations: true, matchEnd: "NA_PROLAZ"}).matchEnd, "NA_PROLAZ");
  assert.throws(() => parseSettings({target: 41, declarations: true, matchEnd: "NA_VISE"}));
  const series = {team1Id: 1, team2Id: 2, target: 41, declarations: true, players: [[1, 2], [3, 4]]};
  assert.equal(parseNewSeries(series).matchEnd, "S_OVIM_DOSTA");
  assert.equal(parseNewSeries({...series, matchEnd: "NA_PROLAZ"}).matchEnd, "NA_PROLAZ");
  assert.throws(() => parseNewSeries({...series, matchEnd: "prolaz"}));
});

test("a hand has both sides' points and zvanja, whether it is custom and who called \"s ovim dosta\"; expectedHands may be left out by the player's answer", () => {
  // zvanja come as JSON has them, keys "3" and "4"
  const hand = {gamePoints: [7, 4], zvanja: [{"3": 1, "4": 0}, {"3": 0, "4": 0}], custom: false, dosta: null};
  const parsed = {gamePoints: [7, 4], zvanja: [{3: 1, 4: 0}, {3: 0, 4: 0}], custom: false, dosta: null};
  assert.deepEqual(parseHandAdd({hand, expectedHands: 3}), {hand: parsed, expectedHands: 3});
  assert.deepEqual(parseHandAdd({hand, expectedHands: null}).expectedHands, null);
  assert.deepEqual(parseHandAdd({hand: {...hand, custom: true, dosta: 2}, expectedHands: 0}).hand.dosta, 2);
  assert.throws(() => parseHandAdd({hand: {...hand, dosta: 3}, expectedHands: 0}));
  assert.throws(() => parseHandAdd({hand: {...hand, gamePoints: [7]}, expectedHands: 0}));
  assert.throws(() => parseHandAdd({hand: {...hand, gamePoints: [100, 0]}, expectedHands: 0}));
});
