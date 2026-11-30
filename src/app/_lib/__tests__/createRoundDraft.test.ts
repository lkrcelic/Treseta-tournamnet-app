import assert from "node:assert/strict";
import {test} from "node:test";
import {CreateRoundDraftValidation, isPlaying, switchTeams} from "../createRoundDraft";
import {leagueNight, leagueNightString} from "../dates";
import {readFileSync} from "node:fs";
import {join} from "node:path";

// Novo kolo remembers what each admin set up for a league tonight; the teams sitting out are taken at the first change,
// so the active switches on Ekipe don't move the list after that.

const teams = [
  {id: 1, active: true},
  {id: 2, active: true},
  {id: 3, active: false},
];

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

test("before any change the active teams play", () => {
  assert.deepEqual(teams.map((t) => isPlaying(t, null)), [true, true, false]);
});

test("the first change takes who sits out now, plus the team switched", () => {
  assert.deepEqual(switchTeams(teams, null, [2], false), [2, 3]);
  // switching on an inactive team: nobody sits out
  assert.deepEqual(switchTeams(teams, null, [3], true), []);
  // a change elsewhere (rounds, window, smoking) takes who sits out as it is
  assert.deepEqual(switchTeams(teams, null, [], true), [3]);
});

test("after that a team's active switch doesn't move it", () => {
  const sittingOut = new Set(switchTeams(teams, null, [], true));
  // team 1 made inactive on Ekipe keeps playing, team 3 made active stays out
  const later = [
    {id: 1, active: false},
    {id: 2, active: true},
    {id: 3, active: true},
  ];
  assert.deepEqual(later.map((t) => isPlaying(t, sittingOut)), [true, true, false]);
  // until it is switched on here
  assert.deepEqual(switchTeams(later, sittingOut, [3], true), []);
});

test("a team added to the league later plays", () => {
  const sittingOut = new Set([3]);
  assert.equal(isPlaying({id: 4, active: true}, sittingOut), true);
});

test("a team taken out of the league is dropped, so it plays when added back", () => {
  const sittingOut = new Set([2, 3]);
  const withoutTwo = teams.filter((t) => t.id !== 2);
  const next = switchTeams(withoutTwo, sittingOut, [1], false);
  assert.deepEqual(next, [1, 3]);
  assert.equal(isPlaying({id: 2, active: true}, new Set(next)), true);
});

test("switching several teams at once (Označi sve)", () => {
  assert.deepEqual(switchTeams(teams, new Set([3]), [1, 2], false), [1, 2, 3]);
  assert.deepEqual(switchTeams(teams, new Set([1, 2, 3]), [1, 2], true), [3]);
});

test("a draft the server refuses", () => {
  const ok = {rounds: 4, window_size: 8, smoking_on: true, smoking_tables: [1, 2], sitting_out: [3]};
  assert.equal(CreateRoundDraftValidation.safeParse(ok).success, true);
  assert.equal(CreateRoundDraftValidation.safeParse({...ok, rounds: 0}).success, false);
  assert.equal(CreateRoundDraftValidation.safeParse({...ok, rounds: 6}).success, false);
  assert.equal(CreateRoundDraftValidation.safeParse({...ok, window_size: 7}).success, false);
  assert.equal(CreateRoundDraftValidation.safeParse({...ok, window_size: 202}).success, false);
  assert.equal(CreateRoundDraftValidation.safeParse({...ok, smoking_tables: [0]}).success, false);
  assert.equal(CreateRoundDraftValidation.safeParse({...ok, sitting_out: [1.5]}).success, false);
  assert.equal(CreateRoundDraftValidation.safeParse({...ok, sitting_out: undefined}).success, false);
});
