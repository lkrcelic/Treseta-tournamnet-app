// The grey line under Večer lige (admin, phone) states nothing until the league's nights, tonight's tables and the
// rounds are in: on a slow connection it read "Sezona je završila" mid-season, then the league's team count, before
// tonight's real line (#39)
import assert from "node:assert/strict";
import {test} from "node:test";
import {tonightLoading, tonightSub, TonightSubInput} from "../ui/adminTonight";

const tonight = "2026-10-30";
const base: TonightSubInput = {
  tonight,
  nights: [{date: "2026-10-23", time: "19:00"}, {date: tonight, time: "19:00"}],
  loading: false,
  state: {kind: "none"},
  places: false,
  time: "19:00",
  teamCount: 24,
  playingTeams: 0,
};

test("Večer lige: while the nights load, the line under the title is empty, never “Sezona je završila”", () => {
  assert.deepEqual(tonightSub({...base, nights: null, loading: true}), []);
  assert.deepEqual(tonightSub({...base, nights: null}), []);
});

test("Večer lige: while tonight's tables or the rounds load, no team count that is about to change", () => {
  assert.deepEqual(tonightSub({...base, loading: true}), []);
});

test("Večer lige: once loaded, a night not started shows its date, time and the league's teams", () => {
  assert.deepEqual(tonightSub(base), ["pet 30. 10. 2026.", "19:00", "24 ekipe"]);
});

test("Večer lige: once loaded, with nothing tonight the line shows the next night's date and time", () => {
  const nights = [{date: "2026-10-23", time: "19:00"}, {date: "2026-11-06", time: "20:00"}];
  assert.deepEqual(tonightSub({...base, nights, time: null}), ["pet 6. 11. 2026.", "20:00", "24 ekipe"]);
});

test("Večer lige: the card and the line wait for the league, tonight's tables, the rounds and the nights", () => {
  const ready = {leagueKnown: true, tablesLoading: false, roundsLoaded: true, nightsLoaded: true, nightsFailed: false};
  assert.equal(tonightLoading(ready), false);
  assert.equal(tonightLoading({...ready, leagueKnown: false}), true);
  assert.equal(tonightLoading({...ready, tablesLoading: true}), true);
  assert.equal(tonightLoading({...ready, roundsLoaded: false}), true);
  // the nights still on their way: no "Nema više večeri" on the card yet
  assert.equal(tonightLoading({...ready, nightsLoaded: false}), true);
  // the nights failed to load: the card shows instead of a spinner for ever (the line stays empty)
  assert.equal(tonightLoading({...ready, nightsLoaded: false, nightsFailed: true}), false);
  assert.deepEqual(tonightSub({...base, nights: null}), []);
});

test("Večer lige: once loaded, a league whose nights are all past has ended its season", () => {
  assert.deepEqual(tonightSub({...base, nights: [{date: "2026-10-23", time: "19:00"}]}), ["Sezona je završila"]);
  assert.deepEqual(tonightSub({...base, nights: []}), ["Dodaj večeri u Upravljanju ligom · Datumi"]);
});

test("Večer lige: once loaded, a night being played counts tonight's teams and tables", () => {
  const state = {kind: "playing", round: 4, at: 4, rounds: 4, done: 3, tables: 12, started: true} as const;
  assert.deepEqual(tonightSub({...base, state, playingTeams: 23}), ["pet 30. 10. 2026.", "23 ekipe", "12 stolova"]);
});

test("Večer lige: a night at two places names both", () => {
  assert.deepEqual(tonightSub({...base, places: true}), ["pet 30. 10. 2026.", "19:00", "24 ekipe", "2 lokacije"]);
});
