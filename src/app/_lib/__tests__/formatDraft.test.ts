// The tournament form's format (DECISIONS 158): a stored format comes back from the form unchanged, so Podaci of a
// started tournament saves without touching the locked part; switching formats keeps the playoff's fields; a field's
// change brings the others with it; each rule's error lands on its own field; Kako će teći's number of teams.
import assert from "node:assert/strict";
import {test} from "node:test";
import {
  AUTO_PUBLISH_REPECHAGE,
  FormatSettings,
  lockedFormatChanged,
  maxTeamsBelowPlayoffError,
  OPEN_SIGNUPS_SWISS_ONLY,
  PLAYOFF_ROUNDS_ERROR,
  REPECHAGE_FEE_ERROR,
  SWISS_SETTINGS,
} from "@/app/_lib/tournamentFormat";
import {changeFormatDraft, FormatDraft, formatDraftErrors, formatDraftOf, formatOfDraft, PLAYOFF_START, previewTeams} from "@/app/_lib/ui/formatDraft";

const PLAYOFF_8: FormatSettings = {format: "SWISS_PLAYOFF", playoff_size: 8, repechage: true, repechage_fee: 15, playoff_best_of: [3, 3, 7], third_place_best_of: 3};
const flags = {openSignups: false, autoPublish: false};
const draft = (t: FormatSettings): FormatDraft => ({...formatDraftOf(t), ...flags});

test("a stored format comes back from the form as it was, so Podaci of a started tournament changes nothing locked", () => {
  for (const t of [SWISS_SETTINGS, PLAYOFF_8, {...PLAYOFF_8, repechage: false, repechage_fee: 0}]) {
    assert.deepEqual(formatOfDraft(draft(t)), t);
    assert.equal(lockedFormatChanged(t, formatOfDraft(draft(t))), false);
  }
  // only the games changed: still nothing locked
  assert.equal(lockedFormatChanged(PLAYOFF_8, formatOfDraft({...draft(PLAYOFF_8), playoffBestOf: [3, 3, 5]})), false);
});

test("a Švicarac holds the playoff a new one starts with, and a playoff without a repasaž 10 € for when it gets one", () => {
  assert.deepEqual(formatDraftOf(SWISS_SETTINGS), {format: "SWISS", ...PLAYOFF_START});
  assert.deepEqual(PLAYOFF_START, {playoffSize: 16, repechage: true, repechageFee: "10", playoffBestOf: [1, 3, 3, 5], thirdPlaceBestOf: 3});
  assert.equal(formatDraftOf({...PLAYOFF_8, repechage: false, repechage_fee: 0}).repechageFee, "10");
});

test("switching to Švicarac and back keeps the playoff as it was picked, and Švicarac sends none of it", () => {
  const picked = draft(PLAYOFF_8);
  const swiss = changeFormatDraft(picked, "format", "SWISS");
  assert.deepEqual(formatOfDraft(swiss), SWISS_SETTINGS);
  assert.deepEqual(changeFormatDraft(swiss, "format", "SWISS_PLAYOFF"), picked);
  // without a repasaž its price isn't sent
  assert.deepEqual(formatOfDraft(changeFormatDraft(picked, "repechage", false)), {...PLAYOFF_8, repechage: false, repechage_fee: 0});
});

test("a field's change brings the others with it: the games follow the playoff's size, the format switches off what it doesn't allow", () => {
  const picked = draft(PLAYOFF_8);
  assert.deepEqual(changeFormatDraft(picked, "playoffSize", 16).playoffBestOf, [1, 3, 3, 7]);
  assert.deepEqual(changeFormatDraft(picked, "playoffSize", 4).playoffBestOf, [3, 7]);
  // other fields of a bigger form stay
  const form = {...draft(SWISS_SETTINGS), openSignups: true, autoPublish: true, name: "Zimski"};
  assert.deepEqual(changeFormatDraft(form, "format", "SWISS_PLAYOFF"), {...form, format: "SWISS_PLAYOFF", openSignups: false, autoPublish: false});
  assert.deepEqual(changeFormatDraft(form, "name", "Ljetni"), {...form, name: "Ljetni"});
});

test("each rule's error lands on its own field of the form", () => {
  const limits = {rounds: "9", maxTeams: ""};
  assert.deepEqual(formatDraftErrors(draft(PLAYOFF_8), limits), {});
  assert.deepEqual(formatDraftErrors(draft(PLAYOFF_8), {rounds: "9", maxTeams: "6"}), {maxTeams: maxTeamsBelowPlayoffError(8)});
  assert.deepEqual(formatDraftErrors(draft(PLAYOFF_8), {rounds: "1", maxTeams: ""}), {rounds: PLAYOFF_ROUNDS_ERROR});
  assert.deepEqual(formatDraftErrors({...draft(PLAYOFF_8), openSignups: true, autoPublish: true}, limits), {openSignups: OPEN_SIGNUPS_SWISS_ONLY, autoPublish: AUTO_PUBLISH_REPECHAGE});
  assert.deepEqual(formatDraftErrors({...draft(PLAYOFF_8), repechageFee: "1000"}, limits), {repechageFee: REPECHAGE_FEE_ERROR});
  assert.deepEqual(formatDraftErrors({...draft(PLAYOFF_8), repechageFee: "abc"}, limits), {repechageFee: REPECHAGE_FEE_ERROR});
  // the price of no repasaž, and anything of a Švicarac's playoff, is never wrong
  assert.deepEqual(formatDraftErrors({...draft(PLAYOFF_8), repechage: false, repechageFee: "abc"}, limits), {});
  assert.deepEqual(formatDraftErrors({...draft(SWISS_SETTINGS), repechageFee: "abc", playoffSize: 8}, {rounds: "1", maxTeams: "6"}), {});
});

test("Kako će teći shows the number the admin set there, else Najveći broj ekipa, else 48", () => {
  assert.equal(previewTeams("", null), 48);
  assert.equal(previewTeams("24", null), 24);
  assert.equal(previewTeams("24", 31), 31);
  // a limit the preview can't show
  for (const limit of ["1", "abc", "501", "2.5"]) assert.equal(previewTeams(limit, null), 48, limit);
});
