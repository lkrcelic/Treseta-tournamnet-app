// Kako će teći's chance for the playoff (DECISIONS 161): a team that drops out of Glavna after a Kolo and buys the
// repasaž; nobody drops after Kolo 1; when every buyer fits into Repasaž's places, every buyer is in; the later a team
// drops, the more points it carries and the better its chance; more buyers make the early chance smaller.
import assert from "node:assert/strict";
import {test} from "node:test";
import {chanceLabel, repechagePlayoffChances} from "@/app/_lib/repechageChances";

test("one chance per Kolo, none for Kolo 1 when nobody drops out", () => {
  const c = repechagePlayoffChances(30, 5, 8, 2, {trials: 400});
  assert.equal(c.length, 5);
  assert.equal(c[0], null);
  for (const p of c.slice(1)) {
    assert.ok(p !== null && p >= 0 && p <= 1);
  }
});

test("a Kolo after which nobody drops out has no chance", () => {
  // 10 teams, playoff 8: 8 drop out over 9 cuts, so the last cut drops nobody
  const c = repechagePlayoffChances(10, 10, 8, 1, {trials: 200});
  assert.equal(c[9], null);
});

test("when every buyer fits into Repasaž's places, every buyer reaches the playoff", () => {
  // 16 teams, playoff 16: 12 drop out and Repasaž gives 12 places
  const c = repechagePlayoffChances(16, 5, 16, 1, {trials: 300, buyRate: 1});
  for (const p of c.slice(1)) assert.equal(p, 1);
});

test("the later a team drops out, the better its chance (48 teams, 8 Kolos, playoff 16, half buy)", () => {
  const c = repechagePlayoffChances(48, 8, 16, 1, {trials: 3000});
  const first = c[1]!;
  const last = c[7]!;
  // the calculator's numbers for these settings: about 32 % after Kolo 2, about 100 % after Kolo 8
  assert.ok(first > 0.27 && first < 0.37, `after Kolo 2: ${first}`);
  assert.ok(last > 0.97, `after Kolo 8: ${last}`);
  assert.ok(c[4]! > first && c[6]! > c[4]!);
});

test("when every team that drops out buys, an early buyer's chance is smaller", () => {
  const half = repechagePlayoffChances(48, 8, 16, 1, {trials: 1500});
  const all = repechagePlayoffChances(48, 8, 16, 1, {trials: 1500, buyRate: 1});
  assert.ok(all[1]! < half[1]! - 0.1, `${all[1]} vs ${half[1]}`);
});

test("the same settings always give the same numbers", () => {
  assert.deepEqual(repechagePlayoffChances(24, 6, 8, 2, {trials: 300}), repechagePlayoffChances(24, 6, 8, 2, {trials: 300}));
});

test("the label is a whole percent, with <1 % and >99 % at the ends", () => {
  assert.equal(chanceLabel(0.318), "32 %");
  assert.equal(chanceLabel(0.003), "<1 %");
  assert.equal(chanceLabel(0.998), ">99 %");
  assert.equal(chanceLabel(1), "100 %");
  assert.equal(chanceLabel(0), "0 %");
});
