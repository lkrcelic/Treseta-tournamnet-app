import assert from "node:assert/strict";
import {test} from "node:test";
import {MAX_ROUNDS, ROUNDS_FILTER_REQUIRED, ROUNDS_BAD_PARAMETER, roundsQuery} from "../roundsQuery";

// GET /api/rounds (#97): it answers only a call narrowed to a night, a league or a team, refuses a parameter that
// isn't a date or an id with a 400 instead of a server error, and never returns more than MAX_ROUNDS rounds.

const query = (s: string) => roundsQuery(new URLSearchParams(s));

test("a call without a night, a league or a team is refused instead of loading every round", () => {
  assert.deepEqual(query(""), {error: ROUNDS_FILTER_REQUIRED});
  assert.deepEqual(query("open=true&active=false&round_number=2"), {error: ROUNDS_FILTER_REQUIRED});
});

test("an id or a date that isn't one is a bad parameter, not a server error", () => {
  for (const s of [
    "league_id=abc",
    "league_id=0",
    "league_id=3abc",
    "league_id=2147483648",
    "team_id=-4",
    "team_id=1.5",
    "round_date=nije-datum",
    "round_date=2026-11-04&round_number=x",
    "league_id=3&round_number=0",
  ]) {
    assert.deepEqual(query(s), {error: ROUNDS_BAD_PARAMETER}, s);
  }
});

test("a night's tables: the rounds of that date in that league, with their scores, and no cap", () => {
  const q = query("round_date=2026-11-04&league_id=3");
  assert.ok(!("error" in q));
  assert.deepEqual(q.where, {
    round_date: {equals: new Date("2026-11-04")},
    leagueRounds: {some: {league_id: 3}},
  });
  assert.equal(q.withScores, true);
  assert.equal(q.take, undefined);
});

test("a team's rounds without a night are capped at MAX_ROUNDS", () => {
  const q = query("team_id=12&open=false&active=true&round_number=4");
  assert.ok(!("error" in q));
  assert.deepEqual(q.where, {
    open: false,
    active: true,
    round_number: 4,
    OR: [{team1_id: 12}, {team2_id: 12}],
  });
  assert.equal(q.withScores, false);
  assert.equal(q.take, MAX_ROUNDS);
});

test("a team's rounds in one league (Moje partije) carry their scores, capped at MAX_ROUNDS", () => {
  const q = query("team_id=12&league_id=3");
  assert.ok(!("error" in q));
  assert.deepEqual(q.where, {OR: [{team1_id: 12}, {team2_id: 12}], leagueRounds: {some: {league_id: 3}}});
  assert.equal(q.withScores, true);
  assert.equal(q.take, MAX_ROUNDS);
});

test("a league's rounds without a night are capped too", () => {
  const q = query("league_id=3");
  assert.ok(!("error" in q));
  assert.equal(q.take, MAX_ROUNDS);
});
