import assert from "node:assert/strict";
import {test} from "node:test";
import {MATCHES_PER_ROUND, roundAfterMatch, roundWinsIncrement, tableDecided} from "../service/round/finish";

// Završi meč: the winner's side gets one more won match, and the round closes once its matches are played (two), else the next match opens. The SQL side (update_team_score) is covered by
// db/roundClose.test.ts (npm run test:db).

test("the winner's side counts one more won match", () => {
  assert.deepEqual(roundWinsIncrement(1), {team1_wins: {increment: 1}});
  assert.deepEqual(roundWinsIncrement(2), {team2_wins: {increment: 1}});
});

test("a league round plays two matches: after the first the next opens, after the second it closes", () => {
  assert.equal(MATCHES_PER_ROUND, 2);
  assert.equal(roundAfterMatch(1, MATCHES_PER_ROUND), "next");
  assert.equal(roundAfterMatch(2, MATCHES_PER_ROUND), "close");
});

test("a 1:1 round still closes after its second match (a draw)", () => {
  // the winners are 1 then 2: the decision depends only on how many matches were played
  assert.equal(roundAfterMatch(2, 2), "close");
});

test("more matches than the round plays (a retried tap) never opens another", () => {
  assert.equal(roundAfterMatch(3, 2), "close");
  assert.equal(roundAfterMatch(0, 2), "next");
});

// Švicarac + playoff (DECISIONS 168): a playoff table is won at the majority of its games
test("a playoff table of 3 closes at 2:0 and goes on at 1:1; of 5 it closes at 3:1", () => {
  assert.equal(roundAfterMatch(2, 3, {team1Wins: 2, team2Wins: 0}), "close");
  assert.equal(roundAfterMatch(2, 3, {team1Wins: 1, team2Wins: 1}), "next");
  assert.equal(roundAfterMatch(1, 3, {team1Wins: 1, team2Wins: 0}), "next");
  assert.equal(roundAfterMatch(4, 5, {team1Wins: 3, team2Wins: 1}), "close");
  assert.equal(roundAfterMatch(4, 5, {team1Wins: 2, team2Wins: 2}), "next");
});

test("a Swiss table of 2 doesn't close at 1:0 though one game would be a majority", () => {
  assert.equal(roundAfterMatch(1, 2), "next");
});

test("no game opens at a decided playoff table, nor at a table that played all its games", () => {
  assert.equal(tableDecided({matches_per_round: 3, majority: true, team1_wins: 2, team2_wins: 0}, 2), "Meč playoffa je već odlučen.");
  assert.equal(tableDecided({matches_per_round: 3, majority: true, team1_wins: 1, team2_wins: 1}, 2), null);
  assert.equal(tableDecided({matches_per_round: 2, majority: false, team1_wins: 1, team2_wins: 0}, 1), null);
  assert.equal(tableDecided({matches_per_round: 2, majority: false, team1_wins: 1, team2_wins: 1}, 2), "Oba meča ove runde već su odigrana.");
});
