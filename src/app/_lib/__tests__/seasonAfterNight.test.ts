// Dnevni poredak's Ukupni poredak on an earlier night: the season table as it was after that night, with its +/−.
import assert from "node:assert/strict";
import {test} from "node:test";
import {recordsUntil, seasonAfterNight} from "../movement";
import {BYE_TEAM_ID} from "../bye";

const [A, B, C, D, E, F] = [1, 2, 3, 4, 5, 6];
const teams = [A, B, C, D, E, F].map((team_id) => ({team_id, team: {team_name: "ABCDEF"[team_id - 1]}}));
const [n1, n2, n3] = ["2025-01-07", "2025-01-14", "2025-01-21"];
const table = (team1_id: number, team2_id: number, team1_wins: number, team2_wins: number, diff: number, round_date: string) =>
  ({team1_id, team2_id, team1_wins, team2_wins, diff, round_date});
const tables = [
  // night 1: A beats B 2:0, C and D draw 1:1, E has the bye; F never plays
  table(A, B, 2, 0, 802, n1),
  table(C, D, 1, 1, -100, n1),
  table(E, BYE_TEAM_ID, 2, 0, 602, n1),
  // night 2: B beats C 2:0, A and E draw 1:1
  table(B, C, 2, 0, 2002, n2),
  table(A, E, 1, 1, 10, n2),
  // night 3: C beats A 2:0
  table(C, A, 2, 0, 500, n3),
];

test("a team's record after a night counts the tables it won, drew and lost by then, as TeamScore does", () => {
  assert.deepEqual(recordsUntil(tables, n2).get(A), {rounds_played: 2, score: 3, point_difference: 812, wins: 1, draws: 1, losses: 0});
  assert.deepEqual(recordsUntil(tables, n3).get(A), {rounds_played: 3, score: 3, point_difference: 312, wins: 1, draws: 1, losses: 1});
  assert.equal(recordsUntil(tables, n3).has(BYE_TEAM_ID), false);
});

test("the table after an earlier night ranks the league's teams by what they had then, a later night not counted", () => {
  const {rows} = seasonAfterNight(teams, tables, [n1, n2, n3], n2);
  assert.deepEqual(rows.map((r) => r.team_id), [A, E, B, D, C, F]);
  // night 3's win isn't C's yet
  assert.deepEqual(
    rows.map((r) => [r.team_id, r.score, r.point_difference, r.wins, r.draws, r.losses]),
    [
      [A, 3, 812, 1, 1, 0],
      [E, 3, 592, 1, 1, 0],
      [B, 2, 1200, 1, 0, 1],
      [D, 1, 100, 0, 1, 0],
      [C, 1, -2102, 0, 1, 1],
      [F, 0, 0, 0, 0, 0],
    ]
  );
});

test("its +/− counts from the league's night before it, as Ukupni poredak showed it that night", () => {
  const after2 = seasonAfterNight(teams, tables, [n1, n2, n3], n2);
  assert.equal(after2.show, true);
  assert.equal(after2.since, n1);
  // after night 1: A, E, D, C, F, B; B went up from 6th to 3rd, D and C one down, F hadn't played (none)
  assert.deepEqual(Object.fromEntries(after2.rows.map((r) => [r.team_id, r.movement])), {[A]: 0, [E]: 0, [B]: 3, [D]: -1, [C]: -1, [F]: null});
});

test("after the league's first night the table has no +/−", () => {
  const after1 = seasonAfterNight(teams, tables, [n1, n2, n3], n1);
  assert.deepEqual([after1.show, after1.since], [false, null]);
  assert.deepEqual(after1.rows.map((r) => r.team_id), [A, E, D, C, F, B]);
  assert.ok(after1.rows.every((r) => r.movement === null));
});

test("teams level after a night stay in that night's order: their meeting on a later night isn't their head-to-head yet", () => {
  // G and H both win their bye 2:0 by 602 on night 1, level on points and difference, and haven't met: G before H by
  // the name. H beats G on night 2.
  const [G, H] = [7, 8];
  const level = [G, H].map((team_id) => ({team_id, team: {team_name: team_id === G ? "G" : "H"}}));
  const meeting = [table(G, BYE_TEAM_ID, 2, 0, 602, n1), table(H, BYE_TEAM_ID, 2, 0, 602, n1), table(H, G, 2, 0, 100, n2)];
  assert.deepEqual(seasonAfterNight(level, meeting, [n1, n2], n1).rows.map((r) => r.team_id), [G, H]);
  // after night 2 H is ahead, and went up from 2nd: the place after night 1 doesn't count night 2's meeting either
  const after2 = seasonAfterNight(level, meeting, [n1, n2], n2);
  assert.deepEqual(after2.rows.map((r) => [r.team_id, r.movement]), [[H, 1], [G, -1]]);
});
