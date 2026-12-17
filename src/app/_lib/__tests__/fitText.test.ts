// A team's name (Upis igre, and since 8.12. the cards, rows and standings that show one) goes through three steps: one
// line at full size, one line a bit smaller, two lines tiny (then "…"); it is fitted again when its box gets another
// width or font size, when the room around the box changes and when the name changes.
// Option B (the place's row on Početna's cards, DECISIONS 137): one line only, full size, then a bit smaller, then "…".
// Option C (the name on Početna's cards, DECISIONS 143): one or two lines at full size, then two a bit smaller, then "…".
// Option D (a Natjecanja row's name, DECISIONS 166): one or two lines at full size, then "…"; never smaller.
import assert from "node:assert/strict";
import {test} from "node:test";
import {type FitBox, fitLines, fitsLines, NAME_STEPS, ONE_LINE_STEPS, refits, ROW_NAME_STEPS, stepStyle, TWO_LINE_STEPS, TWO_LINES_HEIGHT} from "@/app/_lib/ui/fitText";

// a box 141 px wide in a cell 180 px wide, 15 px font, with a name in it; `of` changes what the test is about
const box = (of: Partial<FitBox> = {}): FitBox => ({width: 141, room: [141, 180], fontSize: "15px", text: "Dvajst do Grge Jankesa", ...of});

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
  assert.equal(refits(box({fontSize: "13px"}), box({fontSize: "15px"})), true);
});

test("a new width fits it again, the same width and font size (only the height changed) does not", () => {
  assert.equal(refits(box(), box({width: 136})), true);
  assert.equal(refits(box(), box()), false);
});

test("a box as wide as its name is fitted again when the cell around it grows (a wider window), though its own width stays", () => {
  assert.equal(refits(box({room: [141, 180]}), box({room: [141, 240]})), true);
  assert.equal(refits(box({room: [141, 180]}), box({room: [160, 180]})), true);
});

test("a row that stays on screen and gets another team is fitted again", () => {
  assert.equal(refits(box({text: "Braća bez gaća"}), box({text: "Trnoružac i Snjeguljac"})), true);
});

test("the first measure fits it, a box with no width yet does not", () => {
  assert.equal(refits(null, box()), true);
  assert.equal(refits(null, box({width: 0})), false);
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

test("on one line the name keeps the line height of its row or card and does not wrap, and what still overflows ends in … instead of being cut at the edge", () => {
  for (const fit of [{scale: 1, lines: 1}, {scale: 0.85, lines: 1}] as const) {
    const style = stepStyle(fit);
    assert.equal(style.lineHeight, undefined);
    assert.equal(style.whiteSpace, "nowrap");
    assert.equal(style.textOverflow, "ellipsis");
    assert.equal(style.fontSize, `${fit.scale}em`);
  }
});

test("two tiny lines are tight and stop at two, and a word longer than a line breaks instead of being cut off at the edge", () => {
  const style = stepStyle({scale: 0.72, lines: 2});
  assert.equal(style.fontSize, "0.72em");
  assert.equal(style.lineHeight, 1.15);
  assert.equal(style.WebkitLineClamp, 2);
  assert.equal(style.whiteSpace, "normal");
  // "sportsmacroeconomics" (one word), "Zagorske Luzerice" (held together by a no-break space)
  assert.equal(style.overflowWrap, "anywhere");
});

// Option B: the place's row never grows (the user, 8.12.: "box lokacije se nikad ne proširuje … nemoj nikada u dva reda
// lomiti ime lokacije")
test("option B: a name that fits keeps its full size, a bit too long it is a bit smaller, on one line", () => {
  assert.deepEqual(fitLines(name(140, 140), ONE_LINE_STEPS), {scale: 1, lines: 1});
  assert.deepEqual(fitLines(name(160, 140), ONE_LINE_STEPS), {scale: 0.85, lines: 1});
});

test("option B: longer than that it stays on one line a bit smaller and ends in …, never on two lines", () => {
  for (const width of [200, 380, 900]) {
    const fit = fitLines(name(width, 140), ONE_LINE_STEPS);
    assert.deepEqual(fit, {scale: 0.85, lines: 1}, `${width} px`);
    const style = stepStyle(fit);
    assert.equal(style.whiteSpace, "nowrap");
    assert.equal(style.textOverflow, "ellipsis");
  }
  assert.ok(ONE_LINE_STEPS.every((s) => s.lines === 1));
});

test("option C: a name on one line or on two keeps its full size and the card's line height", () => {
  for (const width of [120, 140, 280]) {
    const fit = fitLines(name(width, 140), TWO_LINE_STEPS);
    assert.deepEqual(fit, {scale: 1, lines: 2, ownLineHeight: true}, `${width} px`);
    const style = stepStyle(fit);
    assert.equal(style.fontSize, "1em");
    assert.equal(style.lineHeight, undefined);
    assert.equal(style.WebkitLineClamp, 2);
  }
});
test("option C: longer than two lines it goes a bit smaller on two lines, then ends in …, never on three", () => {
  assert.deepEqual(fitLines(name(300, 140), TWO_LINE_STEPS), {scale: 0.85, lines: 2, ownLineHeight: true});
  for (const width of [400, 900]) {
    const fit = fitLines(name(width, 140), TWO_LINE_STEPS);
    assert.deepEqual(fit, {scale: 0.85, lines: 2, ownLineHeight: true}, `${width} px`);
    const style = stepStyle(fit);
    assert.equal(style.WebkitLineClamp, 2);
    assert.equal(style.textOverflow, "ellipsis");
    assert.equal(style.lineHeight, undefined);
  }
  // option A's two tiny lines stay tight
  assert.equal(stepStyle({scale: 0.72, lines: 2}).lineHeight, TWO_LINES_HEIGHT);
});
test("option C: the clip has room above the name for a capital's accent (Ć, Š, Ž), given back so nothing moves; A and B as they were", () => {
  for (const fit of TWO_LINE_STEPS) {
    const style = stepStyle(fit);
    assert.equal(style.paddingTop, "0.2em");
    assert.equal(style.marginTop, "-0.2em");
    assert.equal(style.paddingBottom, undefined, "below the second line the third would show");
  }
  for (const fit of [...NAME_STEPS, ...ONE_LINE_STEPS]) {
    assert.equal(stepStyle(fit).paddingTop, undefined);
    assert.equal(stepStyle(fit).marginTop, undefined);
  }
});

// Option D (a Natjecanja row's name, the user 17.12.: the name that goes in two lines bigger): never smaller than full size
test("option D: a name on one line keeps one line at full size, a longer one goes to two lines at full size", () => {
  assert.deepEqual(fitLines(name(140, 140), ROW_NAME_STEPS), {scale: 1, lines: 1});
  for (const width of [160, 200, 280]) assert.deepEqual(fitLines(name(width, 140), ROW_NAME_STEPS), {scale: 1, lines: 2}, `${width} px`);
});

test("option D: longer than two lines it stays at full size on two lines and ends in …, never smaller, never three lines", () => {
  for (const width of [300, 900]) {
    const fit = fitLines(name(width, 140), ROW_NAME_STEPS);
    assert.deepEqual(fit, {scale: 1, lines: 2}, `${width} px`);
    const style = stepStyle(fit);
    assert.equal(style.fontSize, "1em");
    assert.equal(style.WebkitLineClamp, 2);
    assert.equal(style.textOverflow, "ellipsis");
  }
  assert.ok(ROW_NAME_STEPS.every((s) => s.scale === 1));
});
