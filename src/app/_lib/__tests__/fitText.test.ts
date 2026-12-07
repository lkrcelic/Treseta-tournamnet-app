// A team's name shrinks to fit its box on one line (Blok's Upis igre), down to a floor, and never grows.
import assert from "node:assert/strict";
import {test} from "node:test";
import {fitScale} from "@/app/_lib/ui/fitText";

test("a name that fits keeps its size", () => {
  assert.equal(fitScale(140, 60, 0.6), 1);
  assert.equal(fitScale(140, 140, 0.6), 1);
});

test("a longer name shrinks to the box's width, rounded down so it still fits", () => {
  assert.equal(fitScale(140, 200, 0.6), 0.7);
  assert.equal(fitScale(100, 150, 0.6), 0.66);
  assert.ok(150 * fitScale(100, 150, 0.6) <= 100);
});

test("a very long name stops at the floor (the rest ends in an ellipsis)", () => {
  assert.equal(fitScale(100, 400, 0.6), 0.6);
});

test("before the box or the text has a width (not laid out yet) nothing shrinks", () => {
  assert.equal(fitScale(0, 0, 0.6), 1);
  assert.equal(fitScale(0, 50, 0.6), 1);
  assert.equal(fitScale(100, Number.NaN, 0.6), 1);
});
