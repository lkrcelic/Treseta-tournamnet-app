// A team's name in Upis igre goes through three steps: one line at full size, one line a bit smaller, two lines tiny
// (then "…"); it is fitted again when its box gets another width or another font size.
import assert from "node:assert/strict";
import {test} from "node:test";
import {fitLines, fitsLines, refits} from "@/app/_lib/ui/fitText";

// a name of `width` px at full size in a box `box` px wide: on n lines it fits when it needs no more than n widths
// (words not counted, enough for the rule)
const name = (width: number, box: number) => (scale: number, lines: 1 | 2) => width * scale <= box * lines;

test("step 1: a name that fits on one line keeps its full size", () => {
  assert.deepEqual(fitLines(name(120, 140)), {scale: 1, lines: 1});
  assert.deepEqual(fitLines(name(140, 140)), {scale: 1, lines: 1});
});

test("step 2: a bit too long for one line, it stays on one line a bit smaller", () => {
  assert.deepEqual(fitLines(name(160, 140)), {scale: 0.85, lines: 1});
});

test("step 3: too long for that, it goes to two lines in a tiny font", () => {
  assert.deepEqual(fitLines(name(200, 140)), {scale: 0.72, lines: 2});
  assert.deepEqual(fitLines(name(380, 140)), {scale: 0.72, lines: 2});
});

test("longer than two tiny lines, it stays at step 3 (the second line ends in …)", () => {
  assert.deepEqual(fitLines(name(900, 140)), {scale: 0.72, lines: 2});
});

test("the name is fitted again on a new font size at the same width (a taller screen: 13 px to 15 px)", () => {
  assert.equal(refits({width: 141, fontSize: "13px"}, {width: 141, fontSize: "15px"}), true);
});

test("a new width fits it again, the same width and font size (only the height changed) does not", () => {
  assert.equal(refits({width: 141, fontSize: "15px"}, {width: 136, fontSize: "15px"}), true);
  assert.equal(refits({width: 141, fontSize: "15px"}, {width: 141, fontSize: "15px"}), false);
});

test("the first measure fits it, a box with no width yet does not", () => {
  assert.equal(refits(null, {width: 141, fontSize: "15px"}), true);
  assert.equal(refits(null, {width: 0, fontSize: "15px"}), false);
});

test("it fits in n lines with no more than n line boxes, none past the right edge", () => {
  assert.equal(fitsLines([{right: 140}], 140, 1), true);
  assert.equal(fitsLines([{right: 140.4}], 140, 1), true);
  assert.equal(fitsLines([{right: 120}, {right: 90}], 140, 1), false);
  assert.equal(fitsLines([{right: 120}, {right: 90}], 140, 2), true);
  assert.equal(fitsLines([{right: 120}, {right: 90}, {right: 40}], 140, 2), false);
});

test("a word longer than the box does not fit, even on one line", () => {
  assert.equal(fitsLines([{right: 152}], 140, 1), false);
  assert.equal(fitsLines([{right: 152}, {right: 60}], 140, 2), false);
});
