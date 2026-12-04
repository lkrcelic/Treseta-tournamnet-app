import assert from "node:assert/strict";
import {test} from "node:test";
import {handToShow, runningHands} from "../ui/handRows";

test("each hand shows the totals with it counted, its winner and the lead after it", () => {
  const out = runningHands([
    {left: 92, right: 70},
    {left: 84, right: 118},
    {left: 0, right: 162},
  ]);
  assert.deepEqual(
    out.map((h) => [h.total, h.winner, h.leader, h.lead]),
    [
      [[92, 70], 0, 0, 22],
      [[176, 188], 1, 1, 12],
      [[176, 350], 1, 1, 174],
    ],
  );
});

test("a tied hand has no winner and a level match no leader", () => {
  const [a, b] = runningHands([
    {left: 81, right: 81},
    {left: 0, right: 0},
  ]);
  assert.equal(a.winner, null);
  assert.equal(a.leader, null);
  assert.equal(b.lead, 0);
});

test("no hands, no rows", () => {
  assert.deepEqual(runningHands([]), []);
});

// #102: the admin's scorepad keeps the hand that matters in view of its list
test("a table opened, or the board back from entering a hand, shows the newest hand", () => {
  assert.equal(handToShow([11, 12, 13], null, null), 13);
});

test("a new hand on the board shows the newest hand", () => {
  assert.equal(handToShow([11, 12, 13], [11, 12], null), 13);
});

test("a corrected hand stays in view instead of the newest, also when the list was just shown", () => {
  assert.equal(handToShow([11, 12, 13], [11, 12, 13], 12), 12);
  assert.equal(handToShow([11, 12, 13], null, 12), 12);
});

test("a refresh with the same hands, or a deleted hand, leaves the list where it was", () => {
  assert.equal(handToShow([11, 12, 13], [11, 12, 13], null), null);
  assert.equal(handToShow([11, 13], [11, 12, 13], null), null);
});

test("an empty match and a corrected hand that is gone show nothing or the newest by the other rules", () => {
  assert.equal(handToShow([], null, null), null);
  assert.equal(handToShow([11, 12], [11, 12], 99), null);
});
