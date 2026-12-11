import assert from "node:assert/strict";
import {test} from "node:test";
import {arrivalCounts, byeNote, inArrivalFilter, listedFirst, matchesTeam, nightArrival, offListArrival, playingCount, playsTonight, sitsOutLabel, tonightList} from "@/app/_lib/ui/nightTeams";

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
  assert.deepEqual(arrivalCounts(teams, arrivals), {all: 5, here: 2, away: 3, inactive: 2, notConfirmed: 2, listed: 5, offList: 0});
  // nobody confirmed yet (a night without a start time, before the admin's first Potvrdi dolazak)
  assert.deepEqual(arrivalCounts(teams, {}), {all: 5, here: 0, away: 5, inactive: 2, notConfirmed: 5, listed: 5, offList: 0});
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

// A night for selected teams (DECISIONS 147): Kvarta and Pagat are off its list. Kvarta came before it was taken off:
// its arrival stays but doesn't count while it is off the list.
const list = tonightList({list: {team_ids: [1, 2, 4]}});

test("on a night for selected teams only the list's teams play; an arrival of a team off it doesn't count", () => {
  assert.deepEqual(teams.map((t) => playsTonight(t, arrivals[t.id as keyof typeof arrivals], list)), [true, false, false, false, false]);
  assert.equal(playingCount(teams, arrivals, list), 1);
  // back on the list, its arrival counts again
  assert.equal(playingCount(teams, arrivals, tonightList({list: {team_ids: [1, 2, 3, 4]}})), 2);
  // no list: every team plays tonight
  assert.equal(tonightList({list: null}), null);
  assert.equal(tonightList(null), null);
});

test("the filters with a list: Nisu tu is the list's teams that don't play, Izvan popisa the rest", () => {
  const shown = (f: "here" | "away" | "inactive" | "offList") => teams.filter((t) => inArrivalFilter(t, arrivals, f, list)).map((t) => t.name);
  assert.deepEqual(shown("here"), ["Adut"]);
  assert.deepEqual(shown("away"), ["Bura", "Mivi"]);
  assert.deepEqual(shown("offList"), ["Kvarta", "Pagat"]);
  assert.deepEqual(shown("inactive"), ["Kvarta", "Pagat"]);
  // without a list nobody is off it
  assert.deepEqual(teams.filter((t) => inArrivalFilter(t, arrivals, "offList")), []);
});

test("the counts with a list: Na popisu večeri is X od Y, Nije potvrdilo counts the list's teams only", () => {
  assert.deepEqual(arrivalCounts(teams, arrivals, list), {all: 5, here: 1, away: 2, inactive: 2, notConfirmed: 1, listed: 3, offList: 2});
});

test("the table puts the list's teams first, those off it after them, each in the order they came", () => {
  assert.deepEqual(listedFirst(teams, list).map((t) => t.id), [1, 2, 4, 3, 5]);
  assert.deepEqual(listedFirst(teams, null).map((t) => t.id), [1, 2, 3, 4, 5]);
});

// Novo kolo on the phone (M3, DECISIONS 149): Ne igra says why each team of the list sits out, and an odd number
// playing gets a note about the bye

test("Ne igra: a banned team shows its Zabrana in red, whatever its arrival; the others their Dolazak", () => {
  assert.deepEqual(sitsOutLabel(teams[3], came), {label: "Zabrana · trajno", banned: true});
  assert.deepEqual(sitsOutLabel(teams[1], left), {label: "Otišla · 22:10", banned: false});
  assert.deepEqual(sitsOutLabel(teams[4], undefined), {label: "Nije potvrdila", banned: false});
});

test("a team off the list shows its Dolazak only when it came or left; one that never came, or a banned one, none", () => {
  assert.equal(offListArrival(teams[0], came)?.label, "Tu · 19:42");
  assert.equal(offListArrival(teams[1], left)?.label, "Otišla · 22:10");
  assert.equal(offListArrival(teams[4], undefined), null);
  assert.equal(offListArrival(teams[3], came), null);
});

test("an odd number playing gets the bye note; an even one, or too few for a Kolo, none", () => {
  assert.equal(byeNote(16, false), null);
  assert.equal(byeNote(1, true), null);
  assert.equal(byeNote(0, false), null);
  assert.equal(byeNote(3, false), "3 ekipe igraju: jedna dobiva slobodnu rundu.");
  assert.equal(byeNote(15, true), "15 ekipa igra: jedna dobiva slobodnu rundu. Za paran broj dodaj još jednu ekipu na popis večeri.");
  assert.equal(byeNote(21, false), "21 ekipa igra: jedna dobiva slobodnu rundu.");
});
