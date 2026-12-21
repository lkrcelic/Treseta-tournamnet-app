import assert from "node:assert/strict";
import {test} from "node:test";
import {
  addStats,
  blokHandError,
  type BlokHandInput,
  BLOK_TARGETS,
  DEFAULT_TARGET,
  DOSTA_CUSTOM_ERROR,
  dostaSides,
  forSide,
  gameScore,
  gameState,
  gameWinner,
  handStats,
  NO_CUSTOM_NA_PROLAZ,
  scoreHand,
  seriesTally,
  tallyAfterEach,
} from "@/app/_lib/blok/rules";

// Trešeta blok's rules of play (REDESIGN_SYNC_PLAN.md Phase 3): a hand is a league hand (11 points, or a custom hand,
// and zvanja 3 and 4), a partija runs to the serija's target by the rulebook's section 10 as a league match does
// (level at or above the target: on to 10 more; "s ovim dosta" wins with the hand that reaches it), the serija counts
// partije won. Expected values from the rules in BELA_SYNC.md · Game rules and REDESIGN_SYNC_PLAN.md.

const NONE = {3: 0, 4: 0};
const hand = (h: Partial<BlokHandInput> = {}): BlokHandInput => ({gamePoints: [7, 4], zvanja: [{...NONE}, {...NONE}], custom: false, dosta: null, ...h});
// a partija's hands of 11, each [side 1, side 2]
const hands = (...points: [number, number][]) => points.map((p) => hand({gamePoints: p}));

test("the blok plays to 41 by default, and to 31 or 51 when the serija says so", () => {
  assert.deepEqual([...BLOK_TARGETS], [31, 41, 51]);
  assert.equal(DEFAULT_TARGET, 41);
});

test("a hand counts each side's points and zvanja (3 and 4 each)", () => {
  assert.deepEqual(scoreHand(hand({gamePoints: [7, 4], zvanja: [{3: 1, 4: 1}, {...NONE}]})).totals, [14, 4]);
  assert.deepEqual(scoreHand(hand({gamePoints: [2, 9], zvanja: [{...NONE}, {3: 2, 4: 0}]})).totals, [2, 15]);
  // a custom hand is typed freely, its points are its total
  assert.deepEqual(scoreHand(hand({gamePoints: [12, 3], custom: true})).totals, [12, 3]);
});

test("a hand is 11 points (a custom hand anything up to 99 a side), zvanja the cards allow, and no zvanja on a custom hand", () => {
  assert.equal(blokHandError(hand({gamePoints: [7, 5]}), true), "Zbroj bodova mora biti 11.");
  assert.equal(blokHandError(hand({gamePoints: [0, 0], custom: true}), true), "Upiši bodove barem jednoj ekipi.");
  assert.equal(blokHandError(hand({gamePoints: [100, 0], custom: true}), true), "Ručni unos ne može ekipi dati više od 99 bodova.");
  assert.equal(blokHandError(hand({gamePoints: [12, 3], custom: true}), true), null);
  assert.equal(blokHandError(hand({gamePoints: [12, 3], custom: true, zvanja: [{3: 1, 4: 0}, {...NONE}]}), true), "Ručni unos nema zvanja.");
  assert.equal(blokHandError(hand({zvanja: [{3: 0, 4: 4}, {...NONE}]}), true), "Ekipa ne može imati ta zvanja.");
  assert.equal(blokHandError(hand({zvanja: [{3: 4, 4: 0}, {3: 0, 4: 1}]}), true), "Obje ekipe ne mogu imati ta zvanja u istoj igri.");
});

test("a serija without zvanja refuses any zvanje", () => {
  assert.equal(blokHandError(hand({zvanja: [{3: 1, 4: 0}, {...NONE}]}), false), "Ova serija se igra bez zvanja.");
  assert.equal(blokHandError(hand(), false), null);
});

test("\"s ovim dosta\" is only on a custom hand", () => {
  assert.equal(blokHandError(hand({dosta: 1}), true), DOSTA_CUSTOM_ERROR);
  assert.equal(blokHandError(hand({gamePoints: [12, 3], custom: true, dosta: 1}), true), null);
});

test("a partija is won once a side reaches the target with more points", () => {
  // four hands of 11 : 0 to side 1: 44 : 0
  assert.equal(gameWinner(hands([11, 0], [11, 0], [11, 0], [11, 0]), 41), 1);
  assert.equal(gameWinner(hands([11, 0], [11, 0], [11, 0]), 41), null);
  assert.equal(gameWinner(hands([0, 11], [0, 11], [0, 11]), 31), 2);
  assert.deepEqual(gameScore(hands([7, 4], [2, 9]).map(scoreHand)), [9, 13]);
});

test("sides level at or above the target play on to a target 10 higher (41 → 51), and only then is there a winner", () => {
  // 22 : 22 after four hands, then 22 : 22 more: 44 : 44, level past 41
  const level = hands([11, 0], [11, 0], [0, 11], [0, 11], [11, 0], [11, 0], [0, 11], [0, 11]);
  const at = gameState(level, 41);
  assert.deepEqual([at.score, at.target, at.winner], [[44, 44], 51, null]);
  // 55 : 44: past 51 with more points
  assert.equal(gameWinner([...level, hand({gamePoints: [11, 0]})], 41), 1);
});

test("\"s ovim dosta\" wins with the custom hand that reaches the target, even with fewer points; called short of it, it doesn't stand", () => {
  // 30 : 36, then side 1's custom 11 : 10 takes it to 41 : 46: the call wins for side 1 with fewer points
  const before = hands([11, 0], [11, 0], [8, 3], [0, 11], [0, 11], [0, 11]);
  assert.deepEqual(gameState(before, 41).score, [30, 36]);
  const called = gameState([...before, hand({gamePoints: [11, 10], custom: true, dosta: 1})], 41);
  assert.deepEqual([called.score, called.winner, called.calledBy, called.callError], [[41, 46], 1, 1, null]);
  // the same call on a hand that leaves side 1 at 38 doesn't stand
  const short = gameState([...before, hand({gamePoints: [8, 0], custom: true, dosta: 1})], 41);
  assert.equal(short.winner, null);
  assert.equal(short.callError, "Ekipa koja zove „s ovim dosta” mora s tom igrom doći do 41.");
});

// Treseta: a serija's Kraj partije "na prolaz" (the user 20.12., as a tournament's: BELA_SYNC.md · Game rules)
test("na prolaz: once a side is at the target the side with more points wins, and level at or above it plays one more hand without raising the target", () => {
  // 44 : 0 wins as it does "s ovim dosta"
  assert.equal(gameWinner(hands([11, 0], [11, 0], [11, 0], [11, 0]), 41, "NA_PROLAZ"), 1);
  // 44 : 44, level past 41: no winner and still 41, one more hand
  const level = hands([11, 0], [11, 0], [0, 11], [0, 11], [11, 0], [11, 0], [0, 11], [0, 11]);
  const at = gameState(level, 41, "NA_PROLAZ");
  assert.deepEqual([at.score, at.target, at.winner, at.levelAtTarget], [[44, 44], 41, null, true]);
  // that hand decides it: 50 : 49 is side 1's, though 51 isn't reached ("s ovim dosta" it plays on to 51)
  const next = [...level, hand({gamePoints: [6, 5]})];
  assert.deepEqual([gameState(next, 41, "NA_PROLAZ").winner, gameState(next, 41, "NA_PROLAZ").levelAtTarget], [1, false]);
  assert.equal(gameWinner(next, 41), null);
  // "s ovim dosta" has no such flag
  assert.equal(gameState(level, 41).levelAtTarget, false);
});

test("na prolaz has no custom hand and no \"s ovim dosta\": Kaput (11 : 0) is a normal hand", () => {
  assert.equal(blokHandError(hand({gamePoints: [12, 3], custom: true}), true, "NA_PROLAZ"), NO_CUSTOM_NA_PROLAZ);
  assert.equal(blokHandError(hand({gamePoints: [11, 0]}), true, "NA_PROLAZ"), null);
  const before = hands([11, 0], [11, 0], [8, 3], [0, 11], [0, 11], [0, 11]);
  assert.deepEqual(dostaSides(before, hand({gamePoints: [11, 0], custom: true}), 41, "NA_PROLAZ"), []);
  assert.deepEqual(dostaSides(before, hand({gamePoints: [11, 0], custom: true}), 41), [1]);
});

test("the sides that may call \"s ovim dosta\" on a custom hand are those it takes to the target", () => {
  const before = hands([11, 0], [11, 0], [8, 3], [0, 11], [0, 11], [0, 11]);
  assert.deepEqual(dostaSides(before, hand({gamePoints: [11, 10], custom: true}), 41), [1, 2]);
  assert.deepEqual(dostaSides(before, hand({gamePoints: [11, 0], custom: true}), 41), [1]);
  assert.deepEqual(dostaSides(before, hand({gamePoints: [3, 0], custom: true}), 41), []);
  // a hand of 11 asks nothing
  assert.deepEqual(dostaSides(before, hand({gamePoints: [11, 0]}), 41), []);
});

test("the win screen counts each side's zvanja points, its hands of 11 : 0 (Kaput) and its winning \"s ovim dosta\" calls", () => {
  const played = [
    hand({gamePoints: [11, 0], zvanja: [{3: 1, 4: 0}, {...NONE}]}),
    hand({gamePoints: [0, 11], zvanja: [{...NONE}, {3: 0, 4: 1}]}),
    hand({gamePoints: [6, 5]}),
    hand({gamePoints: [11, 0], custom: true, dosta: 1}),
  ];
  const [a, b] = handStats(played);
  // a custom 11 : 0 isn't a Kaput: only a hand of 11 taken whole is
  assert.deepEqual(a, {zvanja: 3, kaput: 1, dosta: 1});
  assert.deepEqual(b, {zvanja: 4, kaput: 1, dosta: 0});
  assert.deepEqual(addStats([a, b], [a, b])[0], {zvanja: 6, kaput: 2, dosta: 2});
});

test("a serija counts the partije each side won and their points; an unfinished partija doesn't count yet", () => {
  const games = [
    {winner: 1 as const, score: [44, 22] as [number, number]},
    {winner: 2 as const, score: [30, 41] as [number, number]},
    {winner: 1 as const, score: [55, 48] as [number, number]},
    {winner: null, score: [20, 19] as [number, number]},
  ];
  assert.deepEqual(seriesTally(games), {wins: [2, 1], points: [129, 111], games: 3});
  assert.deepEqual(
    tallyAfterEach(games).map((t) => t.tally),
    [
      [1, 0],
      [1, 1],
      [2, 1],
    ]
  );
});

test("a viewer on side 2 sees their own side on the left", () => {
  assert.deepEqual(forSide([3, 4], 1), [3, 4]);
  assert.deepEqual(forSide([3, 4], 2), [4, 3]);
});
