import assert from "node:assert/strict";
import {test} from "node:test";
import {
  AUTO_PUBLISH_REPECHAGE,
  bestOfLabel,
  BEST_OF_ERROR,
  BEST_OF_ROUNDS_ERROR,
  durationEstimate,
  durationLabel,
  durationSummary,
  endClock,
  eliminationSchedule,
  FORMAT_SOON_ERROR,
  formatErrors,
  FormatSettings,
  lockedFormatChanged,
  maxTeamsBelowPlayoffError,
  normalizeFormat,
  notPlayableError,
  OPEN_SIGNUPS_SWISS_ONLY,
  playable,
  PLAYOFF_ROUNDS_ERROR,
  PLAYOFF_SIZE_ERROR,
  playoffDefaults,
  playoffRounds,
  playoffSplit,
  REPECHAGE_FEE_ERROR,
  resizeBestOf,
  SWISS_SETTINGS,
  TournamentFormat,
  withFormatRules,
} from "@/app/_lib/tournamentFormat";

// Format turnira (DECISIONS 157): Švicarac + playoff's drops out of A, the playoff's rounds and games, what a
// tournament's format may be, and Novi turnir's estimate of how long it runs

const drops = (teams: number, rounds: number, size: number) => eliminationSchedule(teams, rounds, size).rows.map((r) => r.drops);

test("48 teams, 9 Kolos, playoff 16: nobody drops after Kolo 1, then six 6s and two 4s, and 4 are left in A", () => {
  const {rows, left} = eliminationSchedule(48, 9, 16);
  assert.deepEqual(rows.map((r) => r.drops), [0, 6, 6, 6, 6, 6, 6, 4, 4]);
  assert.deepEqual(rows.map((r) => r.playing), [48, 48, 42, 36, 30, 24, 18, 12, 8]);
  assert.equal(left, 4);
});

test("the drops are even and the bigger ones come first", () => {
  for (const [teams, rounds, size] of [[48, 9, 16], [64, 9, 32], [30, 7, 8], [100, 12, 16], [20, 5, 8], [36, 9, 16]]) {
    const d = drops(teams, rounds, size).slice(1);
    assert.ok(d.every((n) => n % 2 === 0), `${teams}/${rounds}/${size}: ${d}`);
    assert.ok(d.every((n, i) => i === 0 || n <= d[i - 1]), `${teams}/${rounds}/${size}: ${d}`);
    assert.ok(Math.max(...d) - Math.min(...d) <= 2, `${teams}/${rounds}/${size}: ${d}`);
  }
});

test("only the last drop is odd, with an odd number of teams: 47 teams drop 6, 6, 6, 6, 6, 4, 4, 5", () => {
  const {rows, left} = eliminationSchedule(47, 9, 16);
  assert.deepEqual(rows.map((r) => r.drops), [0, 6, 6, 6, 6, 6, 4, 4, 5]);
  assert.equal(left, 4);
});

test("playoff 4 takes one team from A, so its last drop is odd", () => {
  const {rows, left} = eliminationSchedule(48, 9, 4);
  assert.deepEqual(rows.map((r) => r.drops), [0, 6, 6, 6, 6, 6, 6, 6, 5]);
  assert.equal(left, 1);
});

test("A ends with the playoff's quarter whatever the field", () => {
  for (const size of [4, 8, 16, 32]) {
    for (const teams of [size, size + 1, 2 * size, 47, 64, 100]) {
      if (teams < size / 4) continue;
      assert.equal(eliminationSchedule(teams, 9, size).left, size / 4, `${teams} teams, playoff ${size}`);
    }
  }
});

test("fewer teams than the quarter, or a single Kolo, drop nobody", () => {
  assert.deepEqual(eliminationSchedule(3, 9, 16), {rows: [1, 2, 3, 4, 5, 6, 7, 8, 9].map((kolo) => ({kolo, playing: 3, drops: 0})), left: 3});
  assert.deepEqual(eliminationSchedule(20, 1, 8), {rows: [{kolo: 1, playing: 20, drops: 0}], left: 20});
});

test("a quarter of the playoff comes from A and the rest from B", () => {
  assert.deepEqual(playoffSplit(4), {fromA: 1, fromB: 3});
  assert.deepEqual(playoffSplit(8), {fromA: 2, fromB: 6});
  assert.deepEqual(playoffSplit(16), {fromA: 4, fromB: 12});
  assert.deepEqual(playoffSplit(32), {fromA: 8, fromB: 24});
});

test("the playoff's rounds are named from the first to the final, as 1/8, 1/4 and 1/2 finala", () => {
  assert.deepEqual(playoffRounds(4), ["1/2 finala", "Finale"]);
  assert.deepEqual(playoffRounds(8), ["1/4 finala", "1/2 finala", "Finale"]);
  assert.deepEqual(playoffRounds(16), ["1/8 finala", "1/4 finala", "1/2 finala", "Finale"]);
  assert.deepEqual(playoffRounds(32), ["1/16 finala", "1/8 finala", "1/4 finala", "1/2 finala", "Finale"]);
});

test("a playoff of another size keeps the games from the final back and starts its new rounds as a new playoff would", () => {
  assert.deepEqual(resizeBestOf([1, 3, 3, 5], 32), [1, 1, 3, 3, 5]);
  assert.deepEqual(resizeBestOf([1, 3, 5, 7], 8), [3, 5, 7]);
  assert.deepEqual(resizeBestOf([3, 5], 16), [1, 3, 3, 5]);
  assert.deepEqual(resizeBestOf([1, 1, 3, 3, 5], 32), [1, 1, 3, 3, 5]);
  // a bigger playoff keeps the admin's own games for its last rounds
  assert.deepEqual(resizeBestOf([3, 5, 7], 16), [1, 3, 5, 7]);
  assert.deepEqual(resizeBestOf([5, 9], 32), [1, 1, 3, 5, 9]);
});

test("Prijave tijekom cijelog turnira only for a plain Švicarac, Automatska kola not with a repasaž", () => {
  const limits = {rounds: 9, maxTeams: null};
  const playoff = normalizeFormat({...SWISS_SETTINGS, format: "SWISS_PLAYOFF", playoff_size: 16, repechage: true, repechage_fee: 10, ...playoffDefaults(16)});
  assert.deepEqual(formatErrors(SWISS_SETTINGS, {...limits, openSignups: true, autoPublish: true}), {});
  assert.deepEqual(formatErrors(playoff, {...limits, openSignups: true, autoPublish: true}), {open_signups: OPEN_SIGNUPS_SWISS_ONLY, auto_publish: AUTO_PUBLISH_REPECHAGE});
  // a playoff without a repasaž may publish its Kolos by itself, but still takes no sign-ups once it started
  assert.deepEqual(formatErrors({...playoff, repechage: false, repechage_fee: 0}, {...limits, autoPublish: true}), {});
  assert.deepEqual(formatErrors({...playoff, repechage: false, repechage_fee: 0}, {...limits, openSignups: true}), {open_signups: OPEN_SIGNUPS_SWISS_ONLY});
});

test("picking a format or a repasaž switches off what it doesn't allow, and leaves the rest", () => {
  const form = {format: "SWISS" as TournamentFormat, repechage: true, openSignups: true, autoPublish: true, name: "Zimski"};
  assert.equal(withFormatRules(form), form);
  assert.deepEqual(withFormatRules({...form, format: "SWISS_PLAYOFF"}), {...form, format: "SWISS_PLAYOFF", openSignups: false, autoPublish: false});
  assert.deepEqual(withFormatRules({...form, format: "SWISS_PLAYOFF", repechage: false}), {...form, format: "SWISS_PLAYOFF", repechage: false, openSignups: false});
});

test("a new playoff starts with one game before the quarter-final, three to the semi-final, five in the final", () => {
  assert.deepEqual(playoffDefaults(16), {playoff_best_of: [1, 3, 3, 5], third_place_best_of: 3});
  assert.deepEqual(playoffDefaults(32), {playoff_best_of: [1, 1, 3, 3, 5], third_place_best_of: 3});
  assert.deepEqual(playoffDefaults(4), {playoff_best_of: [3, 5], third_place_best_of: 3});
});

test("a match of more games is won by the majority", () => {
  assert.equal(bestOfLabel(1), "1 partija");
  assert.equal(bestOfLabel(3), "do 2 pobjede");
  assert.equal(bestOfLabel(5), "do 3 pobjede");
  assert.equal(bestOfLabel(9), "do 5 pobjeda");
});

const swissPlayoff = (s: Partial<FormatSettings> = {}): FormatSettings => ({
  format: "SWISS_PLAYOFF",
  playoff_size: 16,
  repechage: true,
  repechage_fee: 10,
  ...playoffDefaults(16),
  ...s,
});

test("Švicarac keeps no playoff and no repasaž, whatever the form still holds", () => {
  assert.deepEqual(normalizeFormat({...swissPlayoff(), format: "SWISS"}), SWISS_SETTINGS);
  assert.equal(normalizeFormat(swissPlayoff({repechage: false})).repechage_fee, 0);
  assert.equal(normalizeFormat(swissPlayoff()).repechage_fee, 10);
});

test("a Švicarac + playoff tournament as Novi turnir's design makes it has nothing wrong", () => {
  assert.deepEqual(formatErrors(swissPlayoff(), {rounds: 9, maxTeams: 64}), {});
  assert.deepEqual(formatErrors(swissPlayoff({repechage: false, repechage_fee: 0}), {rounds: 2, maxTeams: null}), {});
  assert.deepEqual(formatErrors(SWISS_SETTINGS, {rounds: 1, maxTeams: 2}), {});
});

test("Grupe + playoff and Playoff are not available yet", () => {
  assert.deepEqual(formatErrors({...swissPlayoff(), format: "GROUPS_PLAYOFF"}, {rounds: 9, maxTeams: null}), {format: FORMAT_SOON_ERROR});
  assert.deepEqual(formatErrors({...swissPlayoff(), format: "PLAYOFF"}, {rounds: 9, maxTeams: null}), {format: FORMAT_SOON_ERROR});
});

test("the playoff has 4, 8, 16 or 32 teams and a number of games for each of its rounds", () => {
  assert.equal(formatErrors(swissPlayoff({playoff_size: 12}), {rounds: 9, maxTeams: null}).playoff_size, PLAYOFF_SIZE_ERROR);
  assert.equal(formatErrors(swissPlayoff({playoff_size: null}), {rounds: 9, maxTeams: null}).playoff_size, PLAYOFF_SIZE_ERROR);
  assert.equal(formatErrors(swissPlayoff({playoff_size: 8}), {rounds: 9, maxTeams: null}).playoff_best_of, BEST_OF_ROUNDS_ERROR);
});

test("a playoff match has an odd number of games, 1 to 9", () => {
  assert.equal(formatErrors(swissPlayoff({playoff_best_of: [1, 3, 4, 5]}), {rounds: 9, maxTeams: null}).playoff_best_of, BEST_OF_ERROR);
  assert.equal(formatErrors(swissPlayoff({playoff_best_of: [1, 3, 3, 11]}), {rounds: 9, maxTeams: null}).playoff_best_of, BEST_OF_ERROR);
  assert.equal(formatErrors(swissPlayoff({third_place_best_of: 0}), {rounds: 9, maxTeams: null}).third_place_best_of, BEST_OF_ERROR);
  assert.equal(formatErrors(swissPlayoff({third_place_best_of: null}), {rounds: 9, maxTeams: null}).third_place_best_of, BEST_OF_ERROR);
});

test("Švicarac + playoff needs two Kolos, room for the playoff's teams and a repasaž of 0 to 999 €", () => {
  assert.equal(formatErrors(swissPlayoff(), {rounds: 1, maxTeams: null}).rounds, PLAYOFF_ROUNDS_ERROR);
  assert.equal(formatErrors(swissPlayoff(), {rounds: 9, maxTeams: 12}).max_teams, maxTeamsBelowPlayoffError(16));
  assert.deepEqual(formatErrors(swissPlayoff(), {rounds: 9, maxTeams: 16}), {});
  assert.equal(formatErrors(swissPlayoff({repechage_fee: 1000}), {rounds: 9, maxTeams: null}).repechage_fee, REPECHAGE_FEE_ERROR);
});

test("once Kolo 1 is out the format, the playoff's size and the repasaž stay; the games of its matches still change", () => {
  assert.equal(lockedFormatChanged(swissPlayoff(), swissPlayoff({playoff_best_of: [1, 1, 3, 7], third_place_best_of: 1})), false);
  assert.equal(lockedFormatChanged(swissPlayoff(), SWISS_SETTINGS), true);
  assert.equal(lockedFormatChanged(swissPlayoff(), swissPlayoff({playoff_size: 8, ...playoffDefaults(8)})), true);
  assert.equal(lockedFormatChanged(swissPlayoff(), swissPlayoff({repechage: false, repechage_fee: 0})), true);
  assert.equal(lockedFormatChanged(swissPlayoff(), swissPlayoff({repechage_fee: 15})), true);
});

test("the organizer starts Švicarac and Švicarac + playoff; the formats not built yet stay closed (DECISIONS 172)", () => {
  assert.equal(playable("SWISS"), true);
  assert.equal(playable("SWISS_PLAYOFF"), true);
  assert.equal(playable("GROUPS_PLAYOFF"), false);
  assert.equal(playable("PLAYOFF"), false);
  assert.equal(notPlayableError("GROUPS_PLAYOFF"), "Grupe + playoff se još ne igra u aplikaciji.");
});

// Trajanje turnira: Novi turnir's design (FA1) for 9 Kolos of 2 games of 35 minutes and playoff 16 from 10:00
const PLAYOFF_16 = {
  ...SWISS_SETTINGS,
  format: "SWISS_PLAYOFF" as const,
  playoff_size: 16,
  repechage: true,
  repechage_fee: 10,
  ...playoffDefaults(16),
};
const close = (a: number, b: number) => Math.abs(a - b) < 1e-9;

test("the Swiss counts every game's full time: 9 Kolos of 2 games of 35 minutes are 10 h 30 min", () => {
  const e = durationEstimate({...PLAYOFF_16, rounds: 9, matches_per_round: 2, game_minutes: 35});
  assert.equal(e.swiss, 630);
  assert.equal(durationLabel(e.swiss), "10 h 30 min");
});

test("playoff 16 (1, do 2, do 2, do 3 pobjede, 3rd place do 2) runs 8 to 12 games, 10.8 expected between equal teams", () => {
  const e = durationEstimate({...PLAYOFF_16, rounds: 9, matches_per_round: 2, game_minutes: 35});
  assert.ok(e.playoff);
  assert.equal(e.playoff.games.min, 8);
  assert.equal(e.playoff.games.max, 12);
  // 1/8 finala 1 + 1/4 finala 2.9375 (the longest of four) + 1/2 finala 2.75 (of two) + Finale with 3rd place 4.125
  assert.ok(close(e.playoff.games.avg, 10.8125), String(e.playoff.games.avg));
  assert.deepEqual([e.playoff.minutes.min, e.playoff.minutes.max].map(durationLabel), ["4 h 40 min", "7 h"]);
  assert.equal(durationLabel(e.playoff.minutes.avg), "6 h 20 min");
});

test("5 minutes of break after every Kolo and playoff round but the last: 9 Kolos and 4 rounds have 12", () => {
  const e = durationEstimate({...PLAYOFF_16, rounds: 9, matches_per_round: 2, game_minutes: 35});
  assert.equal(e.breaks, 60);
  assert.deepEqual([e.total.min, e.total.avg, e.total.max].map(durationLabel), ["16 h 10 min", "17 h 50 min", "18 h 30 min"]);
});

test("from 10:00 the design's tournament is over at about 3:50 the next night, between 2:10 and 4:30", () => {
  const e = durationEstimate({...PLAYOFF_16, rounds: 9, matches_per_round: 2, game_minutes: 35});
  assert.deepEqual(endClock("10:00", e.total.avg), {clock: "3:50", nextDay: true});
  assert.deepEqual(endClock("10:00", e.total.min), {clock: "2:10", nextDay: true});
  assert.deepEqual(endClock("10:00", e.total.max), {clock: "4:30", nextDay: true});
  assert.deepEqual(endClock("18:30", 125), {clock: "20:35", nextDay: false});
});

test("a round lasts as long as its longest match, and the final and 3rd place are played at the same time", () => {
  const oneGame = {...PLAYOFF_16, playoff_size: 4, playoff_best_of: [1, 1], third_place_best_of: 1, rounds: 2, matches_per_round: 1, game_minutes: 30};
  const e = durationEstimate(oneGame);
  assert.deepEqual(e.playoff?.games, {min: 2, avg: 2, max: 2});
  // one match do 2 pobjede averages 2.5 games; the longest of two averages more
  const semis = durationEstimate({...oneGame, playoff_best_of: [3, 1], third_place_best_of: 1});
  assert.ok(close(semis.playoff!.games.avg, 2.75 + 1), String(semis.playoff!.games.avg));
  // a 3rd place do 2 pobjede next to a one-game final makes the last round 2 or 3 games
  const longThird = durationEstimate({...oneGame, playoff_best_of: [1, 1], third_place_best_of: 3});
  assert.deepEqual(longThird.playoff?.games, {min: 1 + 2, avg: 1 + 2.5, max: 1 + 3});
});

test("Švicarac has no playoff, even when the form still holds one's fields: its Kolos and the breaks between them", () => {
  for (const settings of [SWISS_SETTINGS, {...PLAYOFF_16, format: "SWISS" as const}]) {
    const e = durationEstimate({...settings, rounds: 9, matches_per_round: 2, game_minutes: 35});
    assert.equal(e.playoff, null);
    assert.deepEqual(e.total, {min: 670, avg: 670, max: 670});
  }
  assert.equal(durationLabel(45), "45 min");
});

test("Trajanje turnira reads as the design's: each part, the total with its range, and when it ends from Početak", () => {
  const t = {...PLAYOFF_16, rounds: 9, matches_per_round: 2, game_minutes: 35};
  assert.deepEqual(durationSummary(t, "10:00"), {
    swiss: {detail: "9 kola × 2 partije × 35 min", value: "10 h 30 min"},
    playoff: {detail: "1/8, 1/4, 1/2 i finale: 8 do 12 partija, prosječno 11", value: "≈ 6 h 20 min", range: "4 h 40 min – 7 h"},
    breaks: {detail: "12 × 5 min između kola", value: "1 h"},
    total: {value: "≈ 17 h 50 min", range: "najkraće 16 h 10 min, najdulje 18 h 30 min"},
    end: {line: "Početak 10:00, kraj oko 3:50", range: "između 2:10 i 4:30 iduće noći"},
  });
  // Švicarac has one length: no range, and the same day
  const swiss = durationSummary({...SWISS_SETTINGS, rounds: 5, matches_per_round: 1, game_minutes: 30}, "18:30");
  assert.equal(swiss.playoff, null);
  assert.deepEqual([swiss.swiss.detail, swiss.breaks.detail, swiss.total, swiss.end], ["5 kola × 1 partija × 30 min", "4 × 5 min između kola", {value: "2 h 50 min", range: null}, {line: "Početak 18:30, kraj oko 21:20", range: null}]);
  assert.equal(durationSummary({...SWISS_SETTINGS, rounds: 1, matches_per_round: 1, game_minutes: 30}, null).breaks.detail, "Bez pauza");
  // past midnight the end line says so: 9 Kolos of 2 games of 35 min and 8 breaks from 20:00 are 11 h 10 min
  assert.deepEqual(durationSummary({...SWISS_SETTINGS, rounds: 9, matches_per_round: 2, game_minutes: 35}, "20:00").end, {line: "Početak 20:00, kraj oko 7:10 iduće noći", range: null});
  // without a Početak, or one that isn't a time yet, there is no end
  for (const start of [null, "", "10", "abc", "10:0"]) assert.equal(durationSummary({...SWISS_SETTINGS, rounds: 5, matches_per_round: 1, game_minutes: 30}, start).end, null, String(start));
});
