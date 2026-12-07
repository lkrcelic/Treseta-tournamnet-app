import assert from "node:assert/strict";
import {test} from "node:test";
import {BYE_TEAM_ID} from "@/app/_lib/bye";
import {missedTitle, planHeading, roundDotLabel, shareText, shareTitle, smokersLabel, smokingRequest, smokingStart, smokingSummary, smokingTableCount} from "../ui/smoking";

test("Pušački stolovi card line: off, none picked, no smokers, and counts that agree after 'u'", () => {
  assert.equal(smokingSummary(false, [1, 2], 7, 6), "Isključeno · svi stolovi su nepušački");
  assert.equal(smokingSummary(true, [], 7, 6), "Nije odabran nijedan stol");
  assert.equal(smokingSummary(true, [1, 2], 7, 6), "Stolovi 1, 2 · 7 pušača u 6 ekipa");
  assert.equal(smokingSummary(true, [3], 1, 1), "Stol 3 · 1 pušač u 1 ekipi");
  assert.equal(smokingSummary(true, [1, 2, 4], 3, 2), "Stolovi 1, 2, 4 · 3 pušača u 2 ekipe");
  assert.equal(smokingSummary(true, [1], 0, 0), "Stol 1 · nijedna ekipa nema pušača");
  assert.equal(smokingSummary(true, [1, 2], 0, 0), "Stolovi 1, 2 · nijedna ekipa nema pušača");
  assert.equal(smokingSummary(true, [1], 21, 21), "Stol 1 · 21 pušač u 21 ekipi");
});

test("Pušački raspored heading, before and after tonight's rounds", () => {
  assert.equal(planHeading(2, 3, 6), "2 pušačka stola × 3 kola · 6 ekipa s pušačima");
  assert.equal(planHeading(1, 1, 1), "1 pušački stol × 1 kolo · 1 ekipa s pušačima");
  assert.equal(planHeading(5, 4, 2), "5 pušačkih stolova × 4 kola · 2 ekipe s pušačima");
  assert.equal(planHeading(2, 0, 6), "Večeras još nema kola · 6 ekipa s pušačima");
  assert.equal(planHeading(0, 0, 0), "Večeras još nema kola · nijedna ekipa nema pušača");
  assert.equal(planHeading(2, 3, 0), "2 pušačka stola × 3 kola · nijedna ekipa nema pušača");
});

test("Pušački raspored heading when tonight's rounds were made without smoking tables", () => {
  assert.equal(planHeading(0, 3, 6), "Večeras nema pušačkih stolova · 3 kola · 6 ekipa s pušačima");
  assert.equal(planHeading(0, 1, 1), "Večeras nema pušačkih stolova · 1 kolo · 1 ekipa s pušačima");
});

test("smokers under a team name", () => {
  assert.equal(smokersLabel(0), "bez pušača");
  assert.equal(smokersLabel(1), "1 pušač");
  assert.equal(smokersLabel(2), "2 pušača");
  assert.equal(smokersLabel(5), "5 pušača");
});

test("rotation dots, the share in this league and missed nights (DECISIONS 101)", () => {
  assert.equal(roundDotLabel("Kolo 3", true), "Kolo 3: pušački stol");
  assert.equal(roundDotLabel("Kolo 3", false), "Kolo 3: običan stol");
  assert.equal(roundDotLabel("Skica A", null), "Skica A: nije za stolom");
  assert.equal(shareText(3, 12), "3 / 12");
  assert.equal(shareText(0, 0), "0 / 0");
  assert.equal(shareTitle(3, 12), "3 od 12 kola za pušačkim stolom u ovoj ligi");
  assert.equal(shareTitle(0, 1), "0 od 1 kola za pušačkim stolom u ovoj ligi");
  assert.equal(missedTitle(1), "1 večer s pušačem, bez pušačkog stola");
  assert.equal(missedTitle(2), "2 večeri s pušačem, bez pušačkog stola");
  assert.equal(missedTitle(0), "0 večeri s pušačem, bez pušačkog stola");
});

test("Skica kola's Pušački stolovi start as the tournament left them, or off with tables 1 and 2 ready", () => {
  assert.deepEqual(smokingStart([]), {on: false, picked: [1, 2]});
  assert.deepEqual(smokingStart([4, 2]), {on: true, picked: [2, 4]});
});

test("Skica kola sends the picked tables while the switch is on, none while it is off", () => {
  assert.deepEqual(smokingRequest(true, [3, 1, 3]), [1, 3]);
  assert.deepEqual(smokingRequest(false, [1, 2]), []);
  assert.deepEqual(smokingRequest(true, []), []);
});

test("a Kolo's Pušački stolovi chips are its tables without the bye's", () => {
  const table = (team1_id: number, team2_id: number) => ({team1_id, team2_id});
  assert.equal(smokingTableCount([table(1, 2), table(3, 4), table(5, BYE_TEAM_ID)]), 2);
  assert.equal(smokingTableCount([table(BYE_TEAM_ID, 5), table(1, 2)]), 1);
  assert.equal(smokingTableCount([]), 0);
});
