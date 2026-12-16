// Dnevni poredak's tabs: Ukupni poredak is always the first one, and every tab survives a trip through the address.
import {test} from "node:test";
import assert from "node:assert/strict";
import {dailyTabBackLabel, dailyTabFixed, dailyTabFromQuery, dailyTabOnDate, dailyTabQuery, dailyTabs, OVERALL_TAB} from "../ui/dailyTabs";

test("Ukupni poredak is the first tab, then the night's table, then the Kolos", () => {
  const tabs = dailyTabs([1, 2, 3], (n) => n === 3);
  assert.deepEqual(
    tabs.map((t) => t.label),
    ["Ukupni poredak", "Tablica okupljanja", "Kolo 1", "Kolo 2", "Kolo 3"]
  );
  assert.equal(tabs[0].key, OVERALL_TAB);
  assert.equal(tabs.find((t) => t.live)?.label, "Kolo 3");
});

test("a night without a Kolo still has Ukupni poredak beside its table, so the tabs show", () => {
  assert.deepEqual(
    dailyTabs([], () => false).map((t) => t.label),
    ["Ukupni poredak", "Tablica okupljanja"]
  );
});

test("each tab comes back from the address it writes", () => {
  for (const tab of [OVERALL_TAB, 0, 1, 7]) {
    const q = new URLSearchParams(`date=2026-12-10${dailyTabQuery(tab)}`);
    assert.equal(dailyTabFromQuery({tab: q.get("tab"), round: q.get("round")}), tab);
  }
});

test("an address without a tab, or with a round that isn't one, opens the night's table", () => {
  assert.equal(dailyTabFromQuery({tab: null, round: null}), 0);
  assert.equal(dailyTabFromQuery({tab: null, round: "-1"}), 0);
  assert.equal(dailyTabFromQuery({tab: "nesto", round: "abc"}), 0);
});

test("the back pill names the tab a page was opened from", () => {
  assert.equal(dailyTabBackLabel(OVERALL_TAB), "Ukupni poredak");
  assert.equal(dailyTabBackLabel(0), "Dnevni poredak");
  assert.equal(dailyTabBackLabel(4), "Kolo 4");
});

test("?tab=ukupni keeps the computer on Ukupni poredak instead of the Kolo being played", () => {
  assert.equal(dailyTabFixed(dailyTabFromQuery({tab: "ukupni", round: null}), null), true);
  assert.equal(dailyTabFixed(dailyTabFromQuery({tab: null, round: "3"}), null), true);
  assert.equal(dailyTabFixed(0, 12), true);
  // a night opened plainly goes to the live Kolo
  assert.equal(dailyTabFixed(dailyTabFromQuery({tab: null, round: null}), null), false);
});

test("another date keeps Ukupni poredak open, and takes a Kolo back to the night's table", () => {
  assert.equal(dailyTabOnDate(OVERALL_TAB), OVERALL_TAB);
  assert.equal(dailyTabOnDate(3), 0);
  assert.equal(dailyTabOnDate(0), 0);
  assert.equal(dailyTabQuery(dailyTabOnDate(OVERALL_TAB)), "&tab=ukupni");
});
