import assert from "node:assert/strict";
import {test} from "node:test";
import {CreateRoundDraftValidation} from "../createRoundDraft";
import {leagueNight, leagueNightString} from "../dates";
import {readFileSync} from "node:fs";
import {join} from "node:path";

// Novo kolo remembers what each admin set up for a league tonight (Broj kola, Prozor, Pušački stolovi), on the night
// that lasts until 08:00.

test("the night: Zagreb time, and until 08:00 still the night before (DECISIONS #104)", () => {
  // 21:00 in Zagreb (summer time, UTC+2)
  assert.equal(leagueNightString(new Date("2026-10-14T19:00:00Z")), "2026-10-14");
  // 01:30, 06:30 and 07:59 the next morning
  assert.equal(leagueNightString(new Date("2026-10-14T23:30:00Z")), "2026-10-14");
  assert.equal(leagueNightString(new Date("2026-10-15T04:30:00Z")), "2026-10-14");
  assert.equal(leagueNightString(new Date("2026-10-15T05:59:00Z")), "2026-10-14");
  // 08:00
  assert.equal(leagueNightString(new Date("2026-10-15T06:00:00Z")), "2026-10-15");
  // winter time (UTC+1): 07:30 is still the night before, 08:30 is the new day
  assert.equal(leagueNightString(new Date("2026-12-02T06:30:00Z")), "2026-12-01");
  assert.equal(leagueNightString(new Date("2026-12-02T07:30:00Z")), "2026-12-02");
  // as a round's round_date is stored
  assert.equal(leagueNight(new Date("2026-10-14T23:30:00Z")).toISOString(), "2026-10-14T00:00:00.000Z");
});

test("on the Sundays the clocks change the night still ends at 08:00 on the Zagreb clock, not eight hours after midnight", () => {
  // 25.10.2026, the clocks went back at 03:00 (winter time, UTC+1 from then): 07:30 is still Saturday's night, 08:00 is Sunday
  assert.equal(leagueNightString(new Date("2026-10-25T06:30:00Z")), "2026-10-24");
  assert.equal(leagueNightString(new Date("2026-10-25T06:59:00Z")), "2026-10-24");
  assert.equal(leagueNightString(new Date("2026-10-25T07:00:00Z")), "2026-10-25");
  // 29.3.2026, the clocks went forward at 02:00 (summer time, UTC+2 from then): 07:30 is still Saturday's night, 08:00 is Sunday
  assert.equal(leagueNightString(new Date("2026-03-29T05:30:00Z")), "2026-03-28");
  assert.equal(leagueNightString(new Date("2026-03-29T06:00:00Z")), "2026-03-29");
  assert.equal(leagueNightString(new Date("2026-03-29T06:30:00Z")), "2026-03-29");
  // the hour the clocks skip or repeat is still the night before
  assert.equal(leagueNightString(new Date("2026-03-29T01:30:00Z")), "2026-03-28");
  assert.equal(leagueNightString(new Date("2026-10-25T00:30:00Z")), "2026-10-24");
  assert.equal(leagueNightString(new Date("2026-10-25T01:30:00Z")), "2026-10-24");
  // a month's first night after midnight
  assert.equal(leagueNightString(new Date("2026-03-01T03:00:00Z")), "2026-02-28");
});

test("tonight's rounds follow the night, not midnight: a night that runs past midnight stays one night", () => {
  const app = join(__dirname, "..", "..");
  // file → what it decides
  const files: Record<string, string> = {
    "_lib/service/round/insertPairRounds.ts": "the night new rounds go on, the repeat check, the draft lock",
    "_lib/service/round/smoking.ts": "tonight's smoking plan and rotation",
    "api/leagues/[id]/daily-standings/route.ts": "the night's table without a date",
    "league/[leagueId]/daily-standings/page.tsx": "večeras, and no medals before the night is over",
    "_ui/sp/DesktopShell.tsx": "the live dot",
    "league/[leagueId]/manage/page.tsx": "Novo kolo waiting for Skica",
  };
  for (const [file, what] of Object.entries(files)) {
    const src = readFileSync(join(app, file), "utf8");
    assert.match(src, /leagueNight(String)?\(/, `${file} (${what})`);
    assert.doesNotMatch(src, /leagueDate(String)?\(/, `${file} (${what})`);
  }
});

test("a draft the server refuses", () => {
  const ok = {rounds: 4, window_size: 8, smoking_on: true, smoking_tables: [1, 2]};
  assert.equal(CreateRoundDraftValidation.safeParse(ok).success, true);
  assert.equal(CreateRoundDraftValidation.safeParse({...ok, rounds: 0}).success, false);
  assert.equal(CreateRoundDraftValidation.safeParse({...ok, rounds: 6}).success, false);
  assert.equal(CreateRoundDraftValidation.safeParse({...ok, window_size: 7}).success, false);
  assert.equal(CreateRoundDraftValidation.safeParse({...ok, window_size: 202}).success, false);
  assert.equal(CreateRoundDraftValidation.safeParse({...ok, smoking_tables: [0]}).success, false);
});

test("a page loaded before sitting_out was dropped (DECISIONS 151) still sends it: the draft is accepted without it", () => {
  const ok = {rounds: 4, window_size: 8, smoking_on: true, smoking_tables: [1, 2]};
  assert.deepEqual(CreateRoundDraftValidation.parse({...ok, sitting_out: [3]}), ok);
});
