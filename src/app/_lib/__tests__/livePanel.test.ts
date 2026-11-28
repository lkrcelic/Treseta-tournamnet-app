import assert from "node:assert/strict";
import {test} from "node:test";
import {mineFirst, openPill, placeKola, tableCue} from "@/app/_lib/ui/livePanel";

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
