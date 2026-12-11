import assert from "node:assert/strict";
import {test} from "node:test";
import {arrivalCounts, inArrivalFilter, matchesTeam, nightArrival, playingCount, playsTonight} from "@/app/_lib/ui/nightTeams";

// Novo kolo pairs the teams that are here and not banned, also inactive ones, on every night (DECISIONS 146); a banned
// team's arrival doesn't count. The tiles, the filters Sve / Tu / Nisu tu / Neaktivne, the search by team or player,
// and the counts on the league's navy card and the place cards follow the same rule.

const came = {here: true, arrived_at: "2026-12-11T18:42:00.000Z", by: null, by_admin: true, left_at: null, left_by_admin: false};
const left = {...came, here: false, left_at: "2026-12-11T21:10:00.000Z"};
const ban = {until: null, player: null};

const teams = [
  {id: 1, name: "Adut", players: ["ana", "bruno"], active: true},
  {id: 2, name: "Bura", players: ["cvita", "duje"], active: true},
  {id: 3, name: "Kvarta", players: ["ema", "frane"], active: false},
  {id: 4, name: "Mivi", players: ["goran", "hana"], active: true, ban},
  {id: 5, name: "Pagat", players: ["iva", "jure"], active: false},
];
// Adut here, Bura gone, Kvarta (inactive) here, Mivi (banned) said Tu smo before its ban, Pagat (inactive) not come
const arrivals = {1: came, 2: left, 3: came, 4: came};

test("a team plays when it is here and has no ban; one that left or didn't come doesn't", () => {
  assert.deepEqual(teams.map((t) => playsTonight(t, arrivals[t.id as keyof typeof arrivals])), [true, false, true, false, false]);
});

test("a banned team's Tu smo doesn't count: Dolazak says Nije potvrdila", () => {
  assert.equal(nightArrival(teams[3], came).state, "none");
  assert.equal(nightArrival(teams[3], came).label, "Nije potvrdila");
  assert.equal(nightArrival(teams[0], came).state, "here");
  assert.equal(nightArrival(teams[1], left).state, "left");
});

test("the filters: Tu the teams that play, Nisu tu the rest (gone and banned too), Neaktivne the inactive ones here or not", () => {
  const shown = (f: "all" | "here" | "away" | "inactive") => teams.filter((t) => inArrivalFilter(t, arrivals, f)).map((t) => t.name);
  assert.deepEqual(shown("all"), ["Adut", "Bura", "Kvarta", "Mivi", "Pagat"]);
  assert.deepEqual(shown("here"), ["Adut", "Kvarta"]);
  assert.deepEqual(shown("away"), ["Bura", "Mivi", "Pagat"]);
  assert.deepEqual(shown("inactive"), ["Kvarta", "Pagat"]);
});

test("the counts of the tiles and the filters", () => {
  assert.deepEqual(arrivalCounts(teams, arrivals), {all: 5, here: 2, away: 3, inactive: 2, notConfirmed: 2});
  // nobody confirmed yet (a night without a start time, before the admin's first Potvrdi dolazak)
  assert.deepEqual(arrivalCounts(teams, {}), {all: 5, here: 0, away: 5, inactive: 2, notConfirmed: 5});
});

test("the search finds a team by its name or by one of its players", () => {
  assert.equal(matchesTeam(teams[0], "adu"), true);
  assert.equal(matchesTeam(teams[0], "bruno"), true);
  assert.equal(matchesTeam(teams[0], "duje"), false);
});

test("the navy card and a place's N tu count the teams that play, and wait for the arrivals", () => {
  assert.equal(playingCount(teams, arrivals), 2);
  assert.equal(playingCount(teams, {}), 0);
  assert.equal(playingCount(teams, null), null);
  assert.equal(playingCount(null, arrivals), null);
  // the place cards count Podjela's teams (team_id there): the same rule
  assert.equal(playingCount([{id: 4, ban}, {id: 3}], arrivals), 1);
});
