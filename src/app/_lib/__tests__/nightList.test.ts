import assert from "node:assert/strict";
import {test} from "node:test";
import {defaultTop, draftError, firstOfStandings, nightListCount, nightListLabel, notOnListRefusal, onNightList, seesNight, selectedTeamsLabel, selectionChange, TOO_FEW_ERROR, topHelp, withWay} from "@/app/_lib/nightList";

// Ekipe večeri (DECISIONS 147): a league night for the teams on its list only, such as the finale of the top 16

const list = {listed: new Set([1, 2, 3]), played: new Set([4])};

test("a night without a list is every team's; with one, only its teams play the next Kolo", () => {
  assert.equal(onNightList(null, 9), true);
  assert.equal(onNightList(undefined, 9), true);
  assert.equal(onNightList(list, 2), true);
  assert.equal(onNightList(list, 9), false);
  // a team taken off during the night plays no more Kola
  assert.equal(onNightList(list, 4), false);
});

test("a team sees the night when it is on the list, or already played one of its tables that evening", () => {
  assert.equal(seesNight(null, 9), true);
  assert.equal(seesNight(list, 1), true);
  assert.equal(seesNight(list, 4), true);
  assert.equal(seesNight(list, 9), false);
  assert.equal(seesNight({listed: new Set([1])}, 9), false);
});

test("Odaberi prvih N takes exactly N by Ukupni poredak's order, all of a shorter one", () => {
  assert.deepEqual(firstOfStandings([7, 3, 9, 1], 2), [7, 3]);
  assert.deepEqual(firstOfStandings([7, 3], 16), [7, 3]);
  assert.deepEqual(firstOfStandings([7, 3], 0), []);
  // the stepper starts at the finale's 16, or the whole of a smaller league (never under two)
  assert.equal(defaultTop(28), 16);
  assert.equal(defaultTop(10), 10);
  assert.equal(defaultTop(1), 2);
});

test("the labels: Igra 16 ekipa (Datumi), igra 16 ekipa inside a line (Natjecanja), Igra 16 odabranih ekipa (the phone's card)", () => {
  assert.equal(nightListLabel(16), "Igra 16 ekipa");
  assert.equal(nightListLabel(3), "Igraju 3 ekipe");
  assert.equal(nightListLabel(21), "Igra 21 ekipa");
  assert.equal(nightListLabel(16, true), "igra 16 ekipa");
  assert.equal(nightListLabel(2, true), "igraju 2 ekipe");
  assert.equal(selectedTeamsLabel(16), "Igra 16 odabranih ekipa");
  assert.equal(selectedTeamsLabel(3), "Igraju 3 odabrane ekipe");
  assert.equal(selectedTeamsLabel(21), "Igra 21 odabrana ekipa");
});

test("Novo kolo refuses teams off the list by name, sorted", () => {
  assert.equal(notOnListRefusal(["Bura"]), "Ekipa Bura nije na popisu večeri. Prvo je dodaj na popis.");
  assert.equal(notOnListRefusal(["Šnaps", "Bura", "Adut"]), "Ekipe Adut, Bura i Šnaps nisu na popisu večeri. Prvo ih dodaj na popis.");
});

const saved = {selected_only: true, selected_count: 16, team_ids: [1, 2, 3]};

test("Spremi sends the list only when it changed; back to Sve ekipe lige sends only the way and keeps the stored list", () => {
  assert.equal(selectionChange(saved, {selectedOnly: true, top: 16, picked: [3, 2, 1]}), undefined);
  assert.deepEqual(selectionChange(saved, {selectedOnly: true, top: 16, picked: [1, 2, 3, 4]}), {selected_only: true, selected_count: 16, team_ids: [1, 2, 3, 4]});
  assert.deepEqual(selectionChange(saved, {selectedOnly: true, top: 8, picked: [1, 2, 3]}), {selected_only: true, selected_count: 8, team_ids: [1, 2, 3]});
  assert.deepEqual(selectionChange(saved, {selectedOnly: false, top: 16, picked: [1, 2, 3]}), {selected_only: false});
  // a night of every team's stays as it is
  const every = {selected_only: false, selected_count: null, team_ids: []};
  assert.equal(selectionChange(every, {selectedOnly: false, top: null, picked: []}), undefined);
  assert.deepEqual(selectionChange(every, {selectedOnly: true, top: 16, picked: [1, 2]}), {selected_only: true, selected_count: 16, team_ids: [1, 2]});
  // a list kept from before (switched back to Sve) comes back as it was: nothing to send but the way
  assert.deepEqual(selectionChange({...saved, selected_only: false}, {selectedOnly: true, top: 16, picked: [1, 2, 3]}), {selected_only: true});
  // changed on the way back: the whole list
  assert.deepEqual(selectionChange({...saved, selected_only: false}, {selectedOnly: true, top: 16, picked: [1, 2]}), {selected_only: true, selected_count: 16, team_ids: [1, 2]});
});

test("the first switch to Samo odabrane with no list yet takes the first N of Ukupni poredak; a list kept from before stays, and Sve ekipe lige keeps it", () => {
  const order = [9, 4, 7, 1, 5];
  const none = {selectedOnly: false, top: null, picked: []};
  const first = withWay(none, "selected", order, 3);
  assert.deepEqual(first, {selectedOnly: true, top: 3, picked: [9, 4, 7]});
  // back to every team: the list stays in the draft
  const every = withWay(first, "all", order, 3);
  assert.deepEqual(every, {selectedOnly: false, top: 3, picked: [9, 4, 7]});
  // and comes back as it was, not taken again (the stepper says 5 now)
  assert.deepEqual(withWay(every, "selected", order, 5), {selectedOnly: true, top: 3, picked: [9, 4, 7]});
  // a list picked by hand and kept from before
  assert.deepEqual(withWay({selectedOnly: false, top: null, picked: [1, 5]}, "selected", order, 3), {selectedOnly: true, top: null, picked: [1, 5]});
});

test("a list needs two teams; the count beside Tko igra ovu večer", () => {
  assert.equal(draftError({selectedOnly: true, top: null, picked: [1]}), TOO_FEW_ERROR);
  assert.equal(draftError({selectedOnly: true, top: null, picked: [1, 2]}), null);
  assert.equal(draftError({selectedOnly: false, top: null, picked: []}), null);
  assert.equal(nightListCount({selectedOnly: true, top: 16, picked: [1, 2, 3]}, 28), "3 / 28 igra");
  assert.equal(nightListCount({selectedOnly: false, top: 16, picked: [1, 2, 3]}, 28), "28 / 28 igra");
});

test("under Odaberi prvih N: the standings are taken as they are, after the league's last published night", () => {
  assert.match(topHelp("2026-12-16"), /^Uzima poredak kakav je sad \(nakon 16\. 12\.\)\. Popis se poslije ne mijenja sam/);
  assert.match(topHelp(null), /^Uzima poredak kakav je sad\. Popis/);
});
