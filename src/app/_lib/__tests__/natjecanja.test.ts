import assert from "node:assert/strict";
import {test} from "node:test";
import {chipLabel, mojaNatjecanja, mojaNatjecanjaShown, notHereNight, natjecanjaGroups, natjecanjaRows, nightPlace, nightPlaceIds, placeMedal, tabOfNight, tabOfTournament, type NatLeague, type NatTournament} from "@/app/_lib/ui/natjecanja";

// Natjecanja (REDESIGN_PLAN.md package 3): one list of tournaments and league nights, four tabs, by month

const TODAY = "2026-11-28";
const t = (over: Partial<NatTournament> = {}): NatTournament => ({
  id: 7,
  name: "Kup Dubrave",
  date: "2026-11-29",
  start_time: "10:00",
  location: {name: "Kartaš"},
  phase: "upcoming",
  teams: 16,
  max_teams: 24,
  entries_hidden: false,
  registrations_open: true,
  signups_open_now: true,
  me: null,
  my_place: null,
  ...over,
});
const night = (date: string, over: Partial<NatLeague["nights"][number]> = {}) => ({date, time: "19:30", place: "Lanterna", rounds: 0, ...over});
const league = (over: Partial<NatLeague> = {}): NatLeague => ({league_id: 3, name: "Liga Srijeda", nights: [], mine: false, ...over});
const rows = (tab: Parameters<typeof natjecanjaRows>[0]["tab"], over: Partial<Parameters<typeof natjecanjaRows>[0]> = {}) =>
  natjecanjaRows({tab, today: TODAY, night: TODAY, tournaments: [], leagues: [], ...over});

test("a tournament is in Sljedeće before it starts, in Uživo while played, in Završeno when over or cancelled; a day passed unstarted is in none", () => {
  assert.equal(tabOfTournament({phase: "upcoming", date: TODAY}, TODAY), "sljedece");
  assert.equal(tabOfTournament({phase: "active", date: TODAY}, TODAY), "uzivo");
  assert.equal(tabOfTournament({phase: "finished", date: "2026-11-01"}, TODAY), "zavrseno");
  assert.equal(tabOfTournament({phase: "cancelled", date: "2026-12-01"}, TODAY), "zavrseno");
  assert.equal(tabOfTournament({phase: "upcoming", date: "2026-11-27"}, TODAY), null);
});

test("a league night is in Sljedeće with its time, with or without its place (DECISIONS 223), in Uživo tonight once a Kolo is out, in Završeno once played (answer 22)", () => {
  assert.equal(tabOfNight(night("2026-12-02"), TODAY), "sljedece");
  assert.equal(tabOfNight(night("2026-12-02", {time: null}), TODAY), null);
  assert.equal(tabOfNight(night("2026-12-02", {place: null}), TODAY), "sljedece");
  // tonight before its first Kolo is still to come; with a Kolo out it is played
  assert.equal(tabOfNight(night(TODAY), TODAY), "sljedece");
  assert.equal(tabOfNight(night(TODAY, {rounds: 2}), TODAY), "uzivo");
  // after midnight the night is still the 28th's (DECISIONS 104)
  assert.equal(tabOfNight(night("2026-11-28", {rounds: 2}), "2026-11-28"), "uzivo");
  assert.equal(tabOfNight(night("2026-11-21", {rounds: 3}), TODAY), "zavrseno");
  assert.equal(tabOfNight(night("2026-11-21"), TODAY), null);
});

test("Sljedeće's states: Igraš for the player's team, Čekanje on the waiting list or when full, Prijavi while open, Zatvoreno when sign-ups are closed; a league night has no Prijavi (answer 21)", () => {
  const list = rows("sljedece", {
    tournaments: [
      t({id: 1, me: {status: "REGISTERED", active: true, excluded: null}}),
      t({id: 2, me: {status: "WAITING", active: false, excluded: null}}),
      t({id: 3, teams: 24}),
      t({id: 4}),
      t({id: 5, registrations_open: false, signups_open_now: false}),
    ],
    leagues: [league({league_id: 3, mine: true, nights: [night("2026-12-02")]}), league({league_id: 4, name: "Liga Ponedjeljak", nights: [night("2026-12-01")]})],
  });
  const chip = (key: string) => list.find((r) => r.key === key)?.chip?.kind ?? null;
  assert.deepEqual([chip("t1"), chip("t2"), chip("t3"), chip("t4"), chip("t5")], ["igras", "cekanje", "cekanje", "prijavi", "zatvoreno"]);
  assert.equal(chip("l3-2026-12-02"), "igras");
  assert.equal(chip("l4-2026-12-01"), null);
  // the rows: nearest first; a tournament opens its page, a league (for now) its standings
  assert.deepEqual(
    list.map((r) => r.date),
    [...list.map((r) => r.date)].sort()
  );
  assert.equal(list.find((r) => r.key === "t4")?.href, "/turniri/4");
  assert.equal(list.find((r) => r.key === "l4-2026-12-01")?.href, "/league/4/standings");
  // what a row says under the name
  assert.equal(list.find((r) => r.key === "t4")?.sub, "10:00 · 16/24 · Kartaš");
  assert.equal(list.find((r) => r.key === "t5")?.sub, "10:00 · prijave zatvorene · Kartaš");
  assert.equal(list.find((r) => r.key === "l4-2026-12-01")?.sub, "19:30 · Lanterna");
  // a hidden count (Sakrij broj prijava) isn't shown, and doesn't make it look full
  assert.deepEqual(rows("sljedece", {tournaments: [t({id: 6, entries_hidden: true, teams: 0})]}).map((r) => [r.sub, r.chip?.kind]), [["10:00 · Kartaš", "prijavi"]]);
});

test("Tvoje is Sljedeće with only the player's own sign-ups (decision 4)", () => {
  const input = {
    tournaments: [t({id: 1, me: {status: "REGISTERED" as const, active: true, excluded: null}}), t({id: 2}), t({id: 3, phase: "active" as const, date: TODAY, me: {status: "REGISTERED" as const, active: true, excluded: null}})],
    leagues: [league({league_id: 3, mine: true, nights: [night("2026-12-02")]}), league({league_id: 4, nights: [night("2026-12-01")]})],
  };
  assert.deepEqual(
    rows("tvoje", input).map((r) => r.key),
    ["t1", "l3-2026-12-02"]
  );
});

test("Uživo: Stol N where the player sits now, Igraš between tables, Prati for the others; a league opens tonight's Dnevni poredak", () => {
  const list = rows("uzivo", {
    tournaments: [t({id: 1, phase: "active", date: TODAY, me: {status: "REGISTERED", active: true, excluded: null}}), t({id: 2, phase: "active", date: TODAY, signups_open_now: false})],
    leagues: [league({league_id: 3, mine: true, nights: [night(TODAY, {rounds: 1})]}), league({league_id: 4, name: "Liga Ponedjeljak", nights: [night(TODAY, {rounds: 2})]})],
    leagueTable: {table: 7, tournamentId: null},
    tournamentTable: null,
  });
  const by = Object.fromEntries(list.map((r) => [r.key, r]));
  assert.deepEqual(by["l3-2026-11-28"].chip, {kind: "stol", table: 7});
  assert.deepEqual(by["l4-2026-11-28"].chip, {kind: "prati"});
  assert.deepEqual(by.t1.chip, {kind: "igras"});
  assert.deepEqual(by.t2.chip, {kind: "prati"});
  assert.equal(by["l4-2026-11-28"].href, "/league/4/daily-standings");
  assert.equal(by.t1.sub, "16 ekipa · Kartaš");
  assert.ok(list.every((r) => r.live));
  // the tournament's own table gives its Stol
  const own = rows("uzivo", {tournaments: [t({id: 1, phase: "active", date: TODAY, me: {status: "REGISTERED", active: true, excluded: null}})], tournamentTable: {table: 4, tournamentId: 1}});
  assert.deepEqual(own[0].chip, {kind: "stol", table: 4});
  // all of Uživo is today's: one group, Danas
  assert.deepEqual(
    natjecanjaGroups(list, "uzivo", TODAY).map((g) => [g.label, g.rows.length]),
    [["Danas", 4]]
  );
});

test("Uživo: the player's own rows first (Stol N, Igraš), as the canvas has them, then the rest; a league night says tonight's teams and its place", () => {
  const list = rows("uzivo", {
    tournaments: [t({id: 2, name: "A kup", phase: "active", date: TODAY, signups_open_now: false}), t({id: 1, name: "Z kup", phase: "active", date: TODAY, me: {status: "REGISTERED", active: true, excluded: null}})],
    leagues: [league({league_id: 4, name: "Liga Ponedjeljak", nights: [night(TODAY, {rounds: 2, teams: 16})]}), league({league_id: 3, mine: true, nights: [night(TODAY, {rounds: 1, teams: 2})]})],
    leagueTable: {table: 7, tournamentId: null},
    tournamentTable: null,
  });
  // the player's two (their league at Stol 7, their tournament between tables) before the two they only follow; each
  // pair in Uživo's own order (the later start first)
  assert.deepEqual(
    list.map((r) => [r.key, r.chip?.kind]),
    [
      ["l3-2026-11-28", "stol"],
      ["t1", "igras"],
      ["l4-2026-11-28", "prati"],
      ["t2", "prati"],
    ]
  );
  const by = Object.fromEntries(list.map((r) => [r.key, r]));
  assert.equal(by["l4-2026-11-28"].sub, "16 ekipa · Lanterna");
  assert.equal(by["l3-2026-11-28"].sub, "2 ekipe · Lanterna");
  // without a count (an older read), only the place
  assert.equal(rows("uzivo", {leagues: [league({nights: [night(TODAY, {rounds: 1})]})]})[0].sub, "Lanterna");
});

test("Uživo: the player's own come first within a day only; the days stay in order (Danas, then a tournament that went on from Jučer)", () => {
  const yesterday = "2026-11-27";
  const list = rows("uzivo", {
    // the player's tournament still going from yesterday, and another league's night tonight
    tournaments: [t({id: 1, phase: "active", date: yesterday, me: {status: "REGISTERED", active: true, excluded: null}})],
    leagues: [league({league_id: 4, name: "Liga Ponedjeljak", nights: [night(TODAY, {rounds: 1})]})],
  });
  assert.deepEqual(list.map((r) => [r.key, r.chip?.kind]), [
    ["l4-2026-11-28", "prati"],
    ["t1", "igras"],
  ]);
  assert.deepEqual(natjecanjaGroups(list, "uzivo", TODAY).map((g) => g.label), ["Danas", "Jučer"]);
});

test("Završeno: newest first, the team's place or Rezultati, Otkazano; a league night says which gathering it was and opens its Dnevni poredak", () => {
  const list = rows("zavrseno", {
    tournaments: [t({id: 1, phase: "finished", date: "2026-11-15", my_place: 3}), t({id: 2, phase: "finished", date: "2026-11-08"}), t({id: 3, phase: "cancelled", date: "2026-11-01"})],
    leagues: [league({league_id: 3, mine: true, nights: [night("2026-11-05", {rounds: 3}), night("2026-11-12", {rounds: 3}), night("2026-12-02")]})],
  });
  assert.deepEqual(
    list.map((r) => [r.key, r.chip?.kind]),
    [
      ["t1", "mjesto"],
      ["l3-2026-11-12", "rezultati"],
      ["t2", "rezultati"],
      ["l3-2026-11-05", "rezultati"],
      ["t3", "otkazano"],
    ]
  );
  const second = list.find((r) => r.key === "l3-2026-11-12")!;
  assert.equal(second.sub, "2. okupljanje · Lanterna");
  assert.equal(second.href, "/league/3/okupljanje/2026-11-12");
  assert.equal(list.find((r) => r.key === "t1")?.sub, "Kartaš · 16 ekipa");
  assert.equal(list.find((r) => r.key === "t3")?.sub, "Kartaš");
  assert.deepEqual(chipLabel({kind: "mjesto", place: 3}), {text: "3", aria: "Vaše mjesto: 3."});
});

test("Završeno: a league night the player's team played says its place that night, one it didn't play Rezultati (the user, 29.11.)", () => {
  const list = rows("zavrseno", {
    leagues: [league({league_id: 3, mine: true, nights: [night("2026-11-05", {rounds: 3, myPlace: 5}), night("2026-11-12", {rounds: 3, myPlace: null}), night("2026-11-19", {rounds: 3, myPlace: 1})]})],
  });
  assert.deepEqual(
    list.map((r) => [r.key, r.chip]),
    [
      ["l3-2026-11-19", {kind: "mjesto", place: 1}],
      ["l3-2026-11-12", {kind: "rezultati"}],
      ["l3-2026-11-05", {kind: "mjesto", place: 5}],
    ]
  );
  // only a played night: a coming one with a place read (it can't have one) is still Sljedeće's, with no place
  assert.deepEqual(rows("sljedece", {leagues: [league({mine: true, nights: [night("2026-12-02", {myPlace: 2})]})]})[0].chip, {kind: "igras"});
});

test("tonight's league night leaves Uživo for Završeno once played out, before 08:00 (the user, 29.11.), with its place", () => {
  assert.equal(tabOfNight(night(TODAY, {rounds: 3, over: true}), TODAY), "zavrseno");
  assert.equal(tabOfNight(night(TODAY, {rounds: 3, over: false}), TODAY), "uzivo");
  const leagues = [league({league_id: 3, mine: true, nights: [night("2026-11-21", {rounds: 3}), night(TODAY, {rounds: 3, over: true, myPlace: 2})]})];
  assert.deepEqual(rows("uzivo", {leagues}), []);
  const done = rows("zavrseno", {leagues});
  assert.deepEqual(
    done.map((r) => [r.key, r.chip, r.sub, r.live]),
    [
      [`l3-${TODAY}`, {kind: "mjesto", place: 2}, "2. okupljanje · Lanterna", false],
      ["l3-2026-11-21", {kind: "rezultati"}, "1. okupljanje · Lanterna", false],
    ]
  );
  assert.equal(done[0].href, `/league/3/okupljanje/${TODAY}`);
});

test("the place's pill has a medal for the first three places only: gold, silver, bronze", () => {
  assert.deepEqual([1, 2, 3, 4, 12].map(placeMedal), [0, 1, 2, null, null]);
  assert.equal(chipLabel({kind: "mjesto", place: 12}).text, "#12");
});

test("the state's pill has no words (the user, 8.12.): #37 from the fourth place on, the number beside the medal, the table's number, else the icon alone; screen readers still get the words", () => {
  const shown = (c: Parameters<typeof chipLabel>[0]) => chipLabel(c).text;
  assert.deepEqual([1, 2, 3, 4, 37].map((place) => shown({kind: "mjesto", place})), ["1", "2", "3", "#4", "#37"]);
  assert.equal(shown({kind: "stol", table: 4}), "4");
  for (const kind of ["igras", "prijavi", "cekanje", "zatvoreno", "prati", "rezultati", "otkazano"] as const) assert.equal(shown({kind}), null, kind);
  assert.deepEqual(
    [chipLabel({kind: "prijavi"}), chipLabel({kind: "otkazano"}), chipLabel({kind: "stol", table: 4}), chipLabel({kind: "mjesto", place: 37})].map((c) => c.aria),
    ["Prijave otvorene", "Otkazano", "Igraš, stol 4", "Vaše mjesto: 37."]
  );
});

test("the rows go into months in their order (Studeni, Prosinac)", () => {
  const list = rows("sljedece", {tournaments: [t({id: 1, date: "2026-11-29"}), t({id: 2, date: "2026-12-06"}), t({id: 3, date: "2026-12-13"})]});
  assert.deepEqual(
    natjecanjaGroups(list, "sljedece", TODAY).map((g) => [g.label, g.rows.map((r) => r.key)]),
    [
      ["Studeni", ["t1"]],
      ["Prosinac", ["t2", "t3"]],
    ]
  );
});

test("after midnight (until 08:00) the night is yesterday's: its league night is still played, and a tournament of that day is still to come (DECISIONS 104, tournamentDays)", () => {
  const AFTER = {today: "2026-11-29", night: "2026-11-28"};
  const input = {
    ...AFTER,
    tournaments: [t({id: 1, date: "2026-11-28"}), t({id: 2, date: "2026-11-27"})],
    leagues: [league({league_id: 3, mine: true, nights: [night("2026-11-28", {rounds: 2}), night("2026-12-05")]})],
  };
  assert.deepEqual(natjecanjaRows({...input, tab: "uzivo"}).map((r) => r.key), ["l3-2026-11-28"]);
  assert.deepEqual(natjecanjaRows({...input, tab: "sljedece"}).map((r) => r.key), ["t1", "l3-2026-12-05"]);
  // the day before is over: in no tab
  assert.equal(tabOfTournament({phase: "upcoming", date: "2026-11-27"}, AFTER.night), null);
});

test("Uživo (the user, 30.11.): a league team that isn't here tonight (no Tu smo, or left) follows with Prati; a tournament played with open sign-ups says Prijavi to a team not in it", () => {
  const nightRow = (notHere: string | null) => rows("uzivo", {leagues: [league({league_id: 3, mine: true, notHere, nights: [night(TODAY, {rounds: 1})]})]})[0].chip;
  assert.deepEqual(nightRow(TODAY), {kind: "prati"});
  assert.deepEqual(nightRow(null), {kind: "igras"});
  // the team's own table still says Stol (it sits at it)
  assert.deepEqual(rows("uzivo", {leagues: [league({mine: true, notHere: TODAY, nights: [night(TODAY, {rounds: 1})]})], leagueTable: {table: 5, tournamentId: null}})[0].chip, {kind: "stol", table: 5});
  const open = (over: Partial<NatTournament>) => rows("uzivo", {tournaments: [t({id: 2, phase: "active", date: TODAY, ...over})]})[0].chip;
  assert.deepEqual(open({signups_open_now: true}), {kind: "prijavi"});
  assert.deepEqual(open({signups_open_now: false}), {kind: "prati"});
  // a team on its waiting list or out of it doesn't get Prijavi
  assert.deepEqual(open({signups_open_now: true, me: {status: "WAITING", active: true, excluded: null}}), {kind: "prati"});
});

test("Uživo: between tables a team that left (Neaktivna), is out (excluded) or waits follows the tournament with Prati; at its table it is Stol; two of the player's leagues played at once both say Igraš", () => {
  const live = (me: NatTournament["me"]) => rows("uzivo", {tournaments: [t({id: 1, phase: "active", date: TODAY, me})], tournamentTable: {table: 4, tournamentId: 1}})[0].chip;
  // without a table of it
  const between = (me: NatTournament["me"]) => rows("uzivo", {tournaments: [t({id: 1, phase: "active", date: TODAY, me})]})[0].chip;
  assert.deepEqual(between({status: "REGISTERED", active: false, excluded: null}), {kind: "prati"});
  assert.deepEqual(between({status: "REGISTERED", active: true, excluded: {kolo: 1}}), {kind: "prati"});
  assert.deepEqual(between({status: "WAITING", active: false, excluded: null}), {kind: "prati"});
  assert.deepEqual(between({status: "REGISTERED", active: true, excluded: null}), {kind: "igras"});
  // at its table: Stol, also right after Odlazimo nakon ovog kola (no longer active, the table still to play)
  assert.deepEqual(live({status: "REGISTERED", active: true, excluded: null}), {kind: "stol", table: 4});
  assert.deepEqual(live({status: "REGISTERED", active: false, excluded: null}), {kind: "stol", table: 4});
  // the open league table can't tell which of two leagues it is in
  const two = rows("uzivo", {
    leagues: [league({league_id: 3, mine: true, nights: [night(TODAY, {rounds: 1})]}), league({league_id: 4, name: "Liga Ponedjeljak", mine: true, nights: [night(TODAY, {rounds: 1})]})],
    leagueTable: {table: 7, tournamentId: null},
  });
  assert.deepEqual(
    two.map((r) => r.chip),
    [{kind: "igras"}, {kind: "igras"}]
  );
});

test("a past night's gathering counts the nights the league gathered: one without a Kolo doesn't count", () => {
  const list = rows("zavrseno", {leagues: [league({league_id: 3, nights: [night("2026-11-05", {rounds: 3}), night("2026-11-12"), night("2026-11-19", {rounds: 3})]})]});
  assert.deepEqual(
    list.map((r) => r.sub),
    ["2. okupljanje · Lanterna", "1. okupljanje · Lanterna"]
  );
});

test("a night's place: the player's team placed at the second place plays there; otherwise, and for others, the night's place", () => {
  const row = {date: "2026-12-02", place: {name: "Lanterna"}};
  const mine = {slots: {"2026-12-02": 2}, secondPlaces: {"2026-12-02": {name: "Kartaš"}}};
  assert.equal(nightPlace(row, mine), "Kartaš");
  assert.equal(nightPlace(row, {slots: {"2026-12-02": 1}, secondPlaces: mine.secondPlaces}), "Lanterna");
  // not placed yet (before Podjela), or no second place: the night's place, so the night still shows
  assert.equal(nightPlace(row, {slots: {}, secondPlaces: mine.secondPlaces}), "Lanterna");
  assert.equal(nightPlace(row, {slots: {"2026-12-02": 2}, secondPlaces: {}}), "Lanterna");
  assert.equal(nightPlace(row, null), "Lanterna");
  assert.equal(nightPlace({date: "2026-12-02", place: null}, null), null);
});

test("the months carry the year when it isn't this one; Uživo goes by day: Danas, then a tournament that went on from Jučer", () => {
  const list = rows("zavrseno", {tournaments: [t({id: 1, phase: "finished", date: "2026-11-15"}), t({id: 2, phase: "finished", date: "2025-11-20"})]});
  assert.deepEqual(
    natjecanjaGroups(list, "zavrseno", TODAY).map((g) => g.label),
    ["Studeni", "Studeni 2025"]
  );
  const live = rows("uzivo", {tournaments: [t({id: 1, phase: "active", date: "2026-11-27"})], leagues: [league({nights: [night(TODAY, {rounds: 1})]})]});
  assert.deepEqual(
    natjecanjaGroups(live, "uzivo", TODAY).map((g) => [g.label, g.rows.map((r) => r.key)]),
    [
      ["Danas", ["l3-2026-11-28"]],
      ["Jučer", ["t1"]],
    ]
  );
});

test("each row carries the place it is at, for Karta's card (a tournament's place, a night's place)", () => {
  const list = rows("sljedece", {
    tournaments: [t({id: 1, location: {id: 5, name: "Kartaš"}}), t({id: 2, location: {id: null, name: null}})],
    leagues: [league({league_id: 3, nights: [{...night("2026-12-02"), placeId: 9}]})],
  });
  assert.deepEqual(
    list.map((r) => [r.key, r.placeId]),
    [
      ["t1", 5],
      ["t2", null],
      ["l3-2026-12-02", 9],
    ]
  );
});

test("a night's places for Karta: the player's team placed at the second or the first is there only; otherwise the night is at both", () => {
  const row = {date: "2026-12-02", place: {id: 1}, second_location: {id: 2}};
  const placed = (slot: number) => ({slots: {"2026-12-02": slot}, secondPlaces: {"2026-12-02": {id: 2}}});
  assert.deepEqual(nightPlaceIds(row, placed(2)), {placeId: 2, otherPlaceId: null});
  assert.deepEqual(nightPlaceIds(row, placed(1)), {placeId: 1, otherPlaceId: null});
  assert.deepEqual(nightPlaceIds(row, {slots: {}, secondPlaces: {}}), {placeId: 1, otherPlaceId: 2});
  assert.deepEqual(nightPlaceIds(row, null), {placeId: 1, otherPlaceId: 2});
  assert.deepEqual(nightPlaceIds({date: "2026-12-02", place: {id: 1}, second_location: null}, null), {placeId: 1, otherPlaceId: null});
});

test("a league team isn't at tonight's night when it has Potvrda dolaska and didn't say Tu smo or left; with Tu smo, or a night without Potvrda dolaska, it is", () => {
  const mine = (arrival?: {here: boolean} | null, times: Record<string, string> = {[TODAY]: "19:00"}) => ({
    nights: [TODAY],
    times,
    ...(arrival !== undefined ? {arrival: {night: TODAY, arrival}} : {}),
  });
  assert.equal(notHereNight(mine(null), TODAY), TODAY);
  assert.equal(notHereNight(mine({here: false}), TODAY), TODAY);
  assert.equal(notHereNight(mine({here: true}), TODAY), null);
  assert.equal(notHereNight(mine(undefined, {}), TODAY), null);
  assert.equal(notHereNight(undefined, TODAY), null);
});

test("on a two-place night the team whose place has played its Broj kola (no Potvrda dolaska card any more) doesn't play on, while the other place keeps the night in Uživo: Prati", () => {
  // the night has a start time, so Potvrda dolaska; the card is gone because the team's place is over
  const done = {nights: [TODAY], times: {[TODAY]: "19:00"}};
  assert.equal(notHereNight(done, TODAY), TODAY);
  const live = rows("uzivo", {leagues: [league({mine: true, notHere: notHereNight(done, TODAY), nights: [night(TODAY, {rounds: 2, over: false})]})]});
  assert.deepEqual(live.map((r) => r.chip), [{kind: "prati"}]);
});

test("a night for selected teams (canvas N1, N2): Top 16 beside the name; the list's team plays it, anyone else sees it closed and not under Tvoje", () => {
  const top = {list: {count: 16, top: 16}};
  const listed = rows("sljedece", {leagues: [league({mine: true, nights: [night("2026-12-02", {...top, onList: true})]})]})[0];
  assert.equal(listed.tag, "Top 16");
  assert.equal(listed.sub, "19:30 · igra 16 ekipa · Lanterna");
  assert.equal(listed.chip?.kind, "igras");
  const off = rows("sljedece", {leagues: [league({mine: true, nights: [night("2026-12-02", {...top, onList: false})]})]})[0];
  assert.equal(off.tag, "Top 16");
  assert.equal(off.sub, "19:30 · prijave zatvorene · igra 16 ekipa");
  assert.equal(off.chip?.kind, "zatvoreno");
  // outside the league too
  assert.equal(rows("sljedece", {leagues: [league({nights: [night("2026-12-02", top)]})]})[0].chip?.kind, "zatvoreno");
  // Tvoje: only the list's team
  assert.equal(rows("tvoje", {leagues: [league({mine: true, nights: [night("2026-12-02", {...top, onList: true})]})]}).length, 1);
  assert.equal(rows("tvoje", {leagues: [league({mine: true, nights: [night("2026-12-02", {...top, onList: false})]})]}).length, 0);
  // a list picked by hand has no Top N; a night of every team's has neither tag nor count
  const byHand = rows("sljedece", {leagues: [league({mine: true, nights: [night("2026-12-02", {list: {count: 17, top: null}, onList: true})]})]})[0];
  assert.equal(byHand.tag, null);
  assert.equal(byHand.sub, "19:30 · igra 17 ekipa · Lanterna");
  assert.equal(rows("sljedece", {leagues: [league({mine: true, nights: [night("2026-12-02")]})]})[0].tag, null);
});

test("tonight's night for selected teams in Uživo: the list's team plays it (Igraš), a team off the list only follows it (Prati)", () => {
  const tonight = (onList: boolean) => rows("uzivo", {leagues: [league({mine: true, nights: [night(TODAY, {rounds: 1, over: false, list: {count: 16, top: 16}, onList})]})]})[0];
  assert.deepEqual(tonight(true).chip, {kind: "igras"});
  assert.deepEqual(tonight(false).chip, {kind: "prati"});
});

test("Moja natjecanja: only what is over and the player's team played, with its place, newest first; not a cancelled tournament, a missed night or someone else's", () => {
  const list = mojaNatjecanja({
    today: TODAY,
    night: TODAY,
    tournaments: [
      t({id: 1, date: "2026-11-01", phase: "finished", me: {status: "REGISTERED", active: true, excluded: null}, my_place: 2}),
      t({id: 2, date: "2026-11-08", phase: "finished"}),
      t({id: 3, date: "2026-11-15", phase: "cancelled", me: {status: "REGISTERED", active: true, excluded: null}}),
      t({id: 4, date: TODAY, phase: "upcoming", me: {status: "REGISTERED", active: true, excluded: null}}),
    ],
    leagues: [league({mine: true, nights: [night("2026-11-18", {rounds: 3, myPlace: 5}), night("2026-11-25", {rounds: 3})]})],
  });
  assert.deepEqual(
    list.map((r) => [r.key, r.chip]),
    [
      ["l3-2026-11-18", {kind: "mjesto", place: 5}],
      ["t1", {kind: "mjesto", place: 2}],
    ]
  );
  // grouped by month as Završeno
  assert.deepEqual(natjecanjaGroups(list, "zavrseno", TODAY).map((g) => g.rows.length), [2]);
});

test("Moja natjecanja shows the last five until Prikaži sve; five or fewer are all shown", () => {
  const list = mojaNatjecanja({
    today: TODAY,
    night: TODAY,
    tournaments: [],
    leagues: [league({mine: true, nights: Array.from({length: 7}, (_, i) => night(`2026-11-0${i + 1}`, {rounds: 3, myPlace: i + 1}))})],
  });
  const short = mojaNatjecanjaShown(list, false);
  // the newest five
  assert.deepEqual(short.rows.map((r) => r.date), ["2026-11-07", "2026-11-06", "2026-11-05", "2026-11-04", "2026-11-03"]);
  assert.equal(short.hidden, 2);
  assert.deepEqual(mojaNatjecanjaShown(list, true), {rows: list, hidden: 0});
  assert.deepEqual(mojaNatjecanjaShown(list.slice(0, 5), false), {rows: list.slice(0, 5), hidden: 0});
});
