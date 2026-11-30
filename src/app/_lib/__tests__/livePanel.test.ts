import assert from "node:assert/strict";
import {test} from "node:test";
import {kolaLabel, mineFirst, openPill, placeKola, placeMark, swipeTo, tableCue, tableKolo} from "@/app/_lib/ui/livePanel";

// Početna's Poredak i kola under status 3's box (REDESIGN_PLAN.md package 2b, DECISIONS 110): which Kola, which pill
// opens, the player's table first, and the cue on it

test("the Kola are the night's at the team's place, in order; null takes every table of the night", () => {
  const rounds = [
    {round_number: 2, location_slot: 1},
    {round_number: 1, location_slot: 1},
    {round_number: 1, location_slot: 2},
    {round_number: 3, location_slot: 2},
    {round_number: 2, location_slot: 1},
    {round_number: null, location_slot: 1},
  ];
  assert.deepEqual(placeKola(rounds, 1), [1, 2]);
  assert.deepEqual(placeKola(rounds, 2), [1, 3]);
  assert.deepEqual(placeKola(rounds, null), [1, 2, 3]);
});

test("a league night's Kolo pill is named by its place among the night's Kola (Kolo 1, 2), not by the season's round number", () => {
  // the season's rounds 21 and 22 are tonight's first and second Kolo at the team's place, as the blue box says 2/2
  assert.equal(kolaLabel([21, 22], 21), "Kolo 1");
  assert.equal(kolaLabel([21, 22], 22), "Kolo 2");
  // a round that isn't among them keeps its number
  assert.equal(kolaLabel([21, 22], 5), "Kolo 5");
});

test("the pill that opens is the latest Kolo being played, else the latest Kolo, else the standings", () => {
  assert.equal(openPill([1, 2, 3], (n) => n === 2 || n === 1, -1), 2);
  assert.equal(openPill([1, 2, 3], () => false, -1), 3);
  assert.equal(openPill([], () => false, -1), -1, "a league before its first table: Ukupni poredak");
  assert.equal(openPill([], () => false, 0), 0, "a tournament before its first table: Poredak");
});

test("a Kolo's tables: the player's own first, then by table number", () => {
  const rows = [
    {table: 3, mine: false},
    {table: 7, mine: true},
    {table: 1, mine: false},
  ];
  assert.deepEqual(mineFirst(rows).map((r) => r.table), [7, 1, 3]);
  assert.deepEqual(rows.map((r) => r.table), [3, 7, 1], "the list given isn't reordered in place");
});

test("Započni or Nastavi igru only on the player's open table while it isn't done; every other table has no cue", () => {
  const open = {roundId: 12};
  assert.equal(tableCue(open, {id: 12, done: false, started: false}), "Započni igru");
  assert.equal(tableCue(open, {id: 12, done: false, started: true}), "Nastavi igru");
  assert.equal(tableCue(open, {id: 12, done: true, started: true}), null);
  assert.equal(tableCue(open, {id: 13, done: false, started: true}), null);
  assert.equal(tableCue(null, {id: 12, done: false, started: false}), null);
});

test("a swipe across the panel opens the next pill leftwards and the one before rightwards; a short, steep or past-the-end swipe does nothing", () => {
  const keys = [-1, 0, 1, 2];
  assert.equal(swipeTo(keys, 0, -80, 10), 1);
  assert.equal(swipeTo(keys, 0, 80, 10), -1);
  // too short, more down than sideways, past either end
  assert.equal(swipeTo(keys, 0, -50, 0), null);
  assert.equal(swipeTo(keys, 0, -80, 70), null);
  assert.equal(swipeTo(keys, 2, -80, 0), null);
  assert.equal(swipeTo(keys, -1, 80, 0), null);
});

test("a table's Kolo on the card: a league's as the table brings it, a tournament's of the tournament's Kolos, none without a number", () => {
  assert.deepEqual(tableKolo({kolo: [1, 3], roundNumber: 7}, 5), [1, 3]);
  assert.deepEqual(tableKolo({kolo: null, roundNumber: 1}, 3), [1, 3]);
  assert.deepEqual(tableKolo({kolo: null, roundNumber: 2}, 5), [2, 5]);
  assert.equal(tableKolo({kolo: null, roundNumber: null}, 3), null);
});

test("the top three of a standings list get medal colours, or trophies on Ukupni poredak, once a team has played", () => {
  assert.deepEqual([1, 2, 3, 4].map((rank) => placeMark(rank, true, false)), ["medal", "medal", "medal", null]);
  assert.deepEqual([1, 3, 4].map((rank) => placeMark(rank, true, true)), ["trophy", "trophy", null]);
  // before anyone has played nobody is on a podium
  assert.deepEqual([1, 2, 3].map((rank) => placeMark(rank, false, true)), [null, null, null]);
});
