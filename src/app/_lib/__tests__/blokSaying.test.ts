// Izreka dana's text (DECISIONS 144): smaller in steps by its number of characters, never under 15 px, at most 80
// characters, in a box as high as the tallest step; @anonimni igrač when the author hid their username.
import {test} from "node:test";
import assert from "node:assert/strict";
import {SAYING_BOX, SAYING_LINE_HEIGHT, SAYING_MAX, SAYING_STEPS, sayingAuthor, sayingStep} from "@/app/_lib/blok/saying";

test("a saying gets smaller at 26, 46 and 61 characters: 23, 19, 17, then 15 px", () => {
  assert.deepEqual(
    [1, 25, 26, 45, 46, 60, 61, 80].map((n) => sayingStep(n).size),
    [23, 23, 19, 19, 17, 17, 15, 15],
  );
});

test("15 px is the smallest step, and a full saying of 80 characters is in it", () => {
  assert.equal(SAYING_MAX, 80);
  assert.equal(Math.min(...SAYING_STEPS.map((s) => s.size)), 15);
  assert.equal(sayingStep(SAYING_MAX).size, 15);
  assert.equal(SAYING_STEPS[SAYING_STEPS.length - 1].max, SAYING_MAX);
});

test("the saying's box holds every step's lines, so the card is as high for any saying", () => {
  for (const s of SAYING_STEPS) assert.ok(s.lines * s.size * SAYING_LINE_HEIGHT <= SAYING_BOX, `${s.size} px × ${s.lines}`);
  assert.equal(SAYING_BOX, 53);
});

test("the line under the saying is the author's username, or @anonimni igrač when they hid it", () => {
  assert.equal(sayingAuthor("kartas"), "@kartas");
  assert.equal(sayingAuthor(null), "@anonimni igrač");
});
