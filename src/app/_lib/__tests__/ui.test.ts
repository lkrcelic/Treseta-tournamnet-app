import assert from "node:assert/strict";
import {test} from "node:test";
import {count, displayDate, initials, loadMoreLabel, matchesQuery, NOUN, plural, weekdayDate} from "../ui/text";
import {highlightParam, rankTone, splitPodium, standingsTeamHref, statsLine, statsParts, toStandingsRows} from "../ui/standings";
import {desktopTableRow, draftTableRows, filterTables, gamesCaption, koloProgress, liveCount, splitColumns, tableColumns, tableCount, tableFigures, tableHeading, tablesFor, toTableRows} from "../ui/tables";
import {BYE_TEAM_ID, teamLabel} from "../bye";

test("initials from full names, usernames and empty values", () => {
  assert.equal(initials("Marko Marković"), "MM");
  assert.equal(initials("mmarkovic"), "MM");
  assert.equal(initials("ivan.b"), "IB");
  assert.equal(initials("tomo_k"), "TK");
  assert.equal(initials(""), "?");
  assert.equal(initials(undefined), "?");
});

test("dates are shown as dd.mm.yyyy with the Croatian weekday", () => {
  assert.equal(displayDate("2026-02-17"), "17.02.2026");
  assert.equal(displayDate("2026-02-17T00:00:00.000Z"), "17.02.2026");
  assert.equal(weekdayDate("2026-02-17"), "Utorak · 17.02.2026");
});

test("search ignores case and Croatian diacritics", () => {
  assert.ok(matchesQuery("Ličani", "lic"));
  assert.ok(matchesQuery("Međimurci", "medi"));
  assert.ok(matchesQuery("Šibenčani", "SIBEN"));
  assert.ok(matchesQuery("anything", "  "));
  assert.ok(!matchesQuery("Zagorci", "dal"));
});

const standings = [
  {team_id: 1, team: {team_name: "Dalmatinci"}, rounds_played: 6, wins: 5, draws: 0, losses: 1, point_difference: 612, score: 10, active_round_count: 1},
  {team_id: 2, team: {team_name: "Slavonci"}, rounds_played: 6, wins: 4, draws: 1, losses: 1, point_difference: 388, score: 9, active_round_count: 0},
  {team_id: 3, team: {team_name: "Zagorci"}, rounds_played: 6, wins: 4, draws: 0, losses: 2, point_difference: -5, score: 8},
  {team_id: 4, team: {team_name: "Istrani"}, rounds_played: 6, wins: 3, draws: 1, losses: 2, point_difference: 0, score: 7},
];

test("standings rows get rank, sign, live and my-team flags", () => {
  const rows = toStandingsRows(standings, {myTeamNames: ["Zagorci"]});
  assert.equal(rows[0].rank, 1);
  assert.equal(rows[0].teamId, 1);
  // the point difference is signed with a real minus sign, as on the Team and Player pages
  assert.equal(rows[0].diff, "+612");
  assert.equal(rows[2].diff, "\u22125");
  assert.equal(rows[3].diff, "0");
  assert.equal(rows[0].live, true);
  assert.equal(rows[1].live, false);
  assert.deepEqual(rows.map((r) => r.highlight), [false, false, true, false]);
  assert.equal(statsLine(rows[0], false), "5 POB · 0 NER · 1 IZG");
  assert.equal(statsLine(rows[0], true), "6 OK · 5 POB · 0 NER · 1 IZG");
  // a narrow phone leaves out the first part
  assert.deepEqual(statsParts(rows[0], true), {played: "6 OK · ", results: "5 POB · 0 NER · 1 IZG"});
  assert.deepEqual(statsParts(rows[0], false), {played: "", results: "5 POB · 0 NER · 1 IZG"});
});

test("a standings row carries its team's photo for the avatar, or none (the team's letter)", () => {
  const rows = toStandingsRows([{...standings[0], photo_url: "/api/teams/1/photo?v=5"}, {...standings[1], photo_url: null}, standings[2]]);
  assert.deepEqual(rows.map((r) => r.photo), ["/api/teams/1/photo?v=5", null, null]);
});

test("a league opened from a Team page highlights that team by id, instead of the player's own", () => {
  const rows = toStandingsRows(standings, {myTeamNames: ["Zagorci"], highlightTeamId: 2});
  assert.deepEqual(rows.map((r) => r.highlight), [false, true, false, false]);
  // a team that isn't in this league: nothing is highlighted, not even the player's own team
  assert.deepEqual(toStandingsRows(standings, {myTeamNames: ["Zagorci"], highlightTeamId: 99}).map((r) => r.highlight), [false, false, false, false]);
  // by id, not by name: a renamed or same-named team is still the right row
  const renamed = standings.map((s) => (s.team_id === 4 ? {...s, team: {team_name: "Slavonci"}} : s));
  assert.deepEqual(toStandingsRows(renamed, {highlightTeamId: 4}).map((r) => r.highlight), [false, false, false, true]);
  // no highlight asked for: the player's own team, as before
  assert.deepEqual(toStandingsRows(standings, {myTeamNames: ["Zagorci"], highlightTeamId: null}).map((r) => r.highlight), [false, false, true, false]);
  // the daily standings' raw SQL rows may carry the id as a string
  assert.equal(toStandingsRows([{...standings[0], team_id: "7" as unknown as number}], {highlightTeamId: 7})[0].highlight, true);
});

test("standings rows link to their team's page", () => {
  const rows = toStandingsRows(standings);
  assert.equal(standingsTeamHref(rows[1]), "/teams/2");
  assert.equal(standingsTeamHref(toStandingsRows([{...standings[0], team_id: undefined}])[0]), null);
});

test("?team= is read as a team id, anything else is ignored", () => {
  assert.equal(highlightParam("29"), 29);
  assert.equal(highlightParam(" 29 "), 29);
  for (const bad of [null, undefined, "", "0", "-3", "2.5", "abc", "29abc", "1e3", "9999999999"]) assert.equal(highlightParam(bad), null, String(bad));
});

test("podium takes the top three only when there are at least three teams", () => {
  const rows = toStandingsRows(standings);
  const {podium, rest} = splitPodium(rows);
  assert.deepEqual(podium.map((r) => r.name), ["Dalmatinci", "Slavonci", "Zagorci"]);
  assert.deepEqual(rest.map((r) => r.name), ["Istrani"]);
  assert.equal(splitPodium(rows.slice(0, 2)).podium.length, 0);
  assert.equal(splitPodium(rows.map((r) => ({...r, played: 0}))).podium.length, 0);
  assert.equal(toStandingsRows(null).length, 0);
});

const rounds = [
  {id: 11, table_number: 2, team1_id: 3, team2_id: 4, team1: {team_name: "Slavonci"}, team2: {team_name: "Istrani"}, team1_wins: 1, team2_wins: 0, active: true, open: true,
    ongoingMatches: [{player_pair1_score: 312, player_pair2_score: 480}]},
  {id: 10, table_number: 1, team1_id: 1, team2_id: 2, team1: {team_name: "Dalmatinci"}, team2: {team_name: "Zagorci"}, team1_wins: 2, team2_wins: 0, active: false, open: false},
  {id: 12, table_number: 3, team1_id: 5, team2_id: 6, team1: {team_name: "Ličani"}, team2: {team_name: "Podravci"}, team1_wins: 1, team2_wins: 1, active: false, open: false},
  {id: 13, table_number: 4, team1_id: 7, team2_id: 8, team1: {team_name: "Purgeri"}, team2: {team_name: "Boduli"}, team1_wins: 0, team2_wins: 0, active: false, open: true},
];

test("round tables are sorted by table and carry live match points", () => {
  const rows = toTableRows(rounds, ["Zagorci"]);
  assert.deepEqual(rows.map((r) => r.table), [1, 2, 3, 4]);
  assert.equal(rows[1].pointsA, 312);
  assert.equal(rows[1].pointsB, 480);
  assert.equal(rows[0].pointsA, null);
  assert.equal(rows[0].mine, true);
  assert.equal(liveCount(rows), 1);
});

test("a closed table carries each team's point difference over its matches; a table still played or the bye's none", () => {
  const played = [
    ...rounds.map((r) =>
      r.id === 10
        ? {...r, matches: [{player_pair1_score: 1034, player_pair2_score: 748}, {player_pair1_score: 1001, player_pair2_score: 1001 - 96}]}
        : r.id === 12
          ? {...r, matches: [{player_pair1_score: 700, player_pair2_score: 1001}, {player_pair1_score: 1001, player_pair2_score: 700}]}
          : {...r, matches: [{player_pair1_score: 1001, player_pair2_score: 650}]}
    ),
    {id: 14, table_number: 5, team1_id: BYE_TEAM_ID, team2_id: 9, team1: {team_name: "Bye"}, team2: {team_name: "Zovi na babu"}, team1_wins: 0, team2_wins: 2, active: false, open: false, matches: []},
  ];
  const rows = toTableRows(played);
  assert.deepEqual([rows[0].diffA, rows[0].diffB], [382, -382]);
  // an even round is 0 on both sides
  assert.ok(Object.is(rows[2].diffA, 0) && Object.is(rows[2].diffB, 0));
  // live (table 2) and not started (table 4): the round is not closed yet
  assert.deepEqual([rows[1].diffA, rows[3].diffA], [null, null]);
  assert.deepEqual([rows[4].diffA, rows[4].diffB], [null, null]);
  // without the matches from the API: nothing to show
  assert.equal(toTableRows(rounds)[0].diffA, null);
});

test("a table being played leads with its partija's points and the partije won aside; any other with the wins", () => {
  const played = rounds.map((r) => (r.id === 10 ? {...r, matches: [{player_pair1_score: 1034, player_pair2_score: 748}, {player_pair1_score: 1001, player_pair2_score: 905}]} : r));
  const [closed, live, even, notStarted] = toTableRows(played);
  // live: 312 : 480 big, 1 : 0 in grey
  assert.deepEqual(tableFigures(live), {lead: "points", main: [312, 480], aside: ["1", "0"]});
  // closed: the wins big, each team's point difference in grey, as before
  assert.deepEqual(tableFigures(closed), {lead: "wins", main: [2, 0], aside: ["+382", "−382"]});
  // closed without the matches from the API, and not started: the wins alone
  assert.deepEqual(tableFigures(even), {lead: "wins", main: [1, 1], aside: null});
  assert.deepEqual(tableFigures(notStarted), {lead: "wins", main: [0, 0], aside: null});
  // live before its partija has any points from the API: the wins
  assert.deepEqual(tableFigures({...live, pointsA: null, pointsB: null}), {lead: "wins", main: [1, 0], aside: null});
});

test("a playoff table counts games: over, its games without a difference; on the computer partije under them, or the game being played", () => {
  const played = rounds.map((r) => (r.id === 10 ? {...r, matches: [{player_pair1_score: 1034, player_pair2_score: 748}, {player_pair1_score: 1001, player_pair2_score: 905}]} : r));
  const [closed, live, , notStarted] = toTableRows(played.map((r) => ({...r, playoff: {slot: 1, name: "1/4 finala", best_of: 3}})));
  assert.equal(closed.games, true);
  assert.equal(toTableRows(played)[0].games, undefined);
  // the phone: as any table while one is played (the game's points big, games won small); over, the games alone
  assert.deepEqual(tableFigures(live), {lead: "points", main: [312, 480], aside: ["1", "0"]});
  assert.deepEqual(tableFigures(closed), {lead: "wins", main: [2, 0], aside: null});
  // the computer's line under the games
  assert.equal(gamesCaption(closed), "partije");
  assert.equal(gamesCaption(live), "2. partija · 312 : 480");
  assert.equal(gamesCaption({...live, pointsA: null, pointsB: null}), "2. partija");
  assert.equal(gamesCaption(notStarted), null);
  assert.equal(gamesCaption(toTableRows(played)[0]), null);
  // the computer's row: the games big also while a game is played, which the phone shows as points; a Swiss table keeps
  // the points big and its difference once closed
  assert.deepEqual(desktopTableRow(live).figures, {lead: "wins", main: [1, 0], aside: null});
  assert.equal(desktopTableRow(live).caption, "2. partija · 312 : 480");
  assert.match(desktopTableRow(live).label, /: .* 1 : 0 .*, uživo, 2\. partija · 312 : 480$/);
  assert.match(desktopTableRow(closed).label, /, partije$/);
  const swissRows = toTableRows(played);
  assert.deepEqual(desktopTableRow(swissRows[1]).figures, tableFigures(swissRows[1]));
  assert.match(desktopTableRow(swissRows[0]).label, /, razlika \+382 : −382$/);
});

test("a published round's tables carry the teams' photos for the avatars; rows without them (Skica) have none", () => {
  const published = rounds.map((r) => ({...r, team1: {...r.team1, photo_url: r.id === 10 ? "/api/teams/1/photo?v=7" : null}, team2: {...r.team2, photo_url: null}}));
  const rows = toTableRows(published);
  assert.equal(rows[0].photoA, "/api/teams/1/photo?v=7");
  assert.equal(rows[0].photoB, null);
  // no photo_url from the API: no avatars at all, not the teams' letters
  const plain = toTableRows(rounds);
  assert.equal("photoA" in plain[0], false);
  assert.equal("photoB" in plain[0], false);
});

test("table filters by status, team name and table number", () => {
  const rows = toTableRows(rounds);
  assert.equal(filterTables(rows, "all").length, 4);
  assert.deepEqual(filterTables(rows, "live").map((r) => r.table), [2]);
  // a table that has not started yet is neither live nor done
  assert.deepEqual(filterTables(rows, "done").map((r) => r.table), [1, 3]);
  assert.deepEqual(filterTables(rows, "all", "lic").map((r) => r.table), [3]);
  assert.deepEqual(filterTables(rows, "all", "3").map((r) => r.table), [3]);
  assert.equal(filterTables(rows, "live", "dal").length, 0);
});

test("the bye's side of a table reads Slobodna runda, not its team name", () => {
  const byeRound = {id: 14, table_number: 5, team1_id: BYE_TEAM_ID, team2_id: 9, team1: {team_name: "Bye"}, team2: {team_name: "Zovi na babu"}, team1_wins: 0, team2_wins: 2, active: false, open: false};
  const rows = toTableRows([...rounds, byeRound, {...byeRound, id: 15, table_number: 6, team1_id: 9, team2_id: BYE_TEAM_ID, team1: byeRound.team2, team2: byeRound.team1}]);
  const [first, second] = rows.filter((r) => r.bye);
  assert.deepEqual([first.teamA, first.teamB], ["Slobodna runda", "Zovi na babu"]);
  assert.deepEqual([second.teamA, second.teamB], ["Zovi na babu", "Slobodna runda"]);
  // the ids stay as they are, and the other tables keep their names
  assert.equal(first.teamAId, BYE_TEAM_ID);
  assert.deepEqual(rows.filter((r) => !r.bye).map((r) => r.teamA), ["Dalmatinci", "Slavonci", "Ličani", "Purgeri"]);
  // the search finds the bye's tables by what is shown
  assert.deepEqual(filterTables(rows, "all", "slobodna").map((r) => r.table), [5, 6]);
  assert.equal(filterTables(rows, "all", "bye").length, 0);
  assert.equal(teamLabel(BYE_TEAM_ID, "Bye"), "Slobodna runda");
  assert.equal(teamLabel(9, "Zovi na babu"), "Zovi na babu");
  assert.equal(teamLabel(null, "Ekipa"), "Ekipa");
});

test("desktop round view uses 1, 2 or 3 columns by team count", () => {
  assert.equal(tableColumns(8), 1);
  assert.equal(tableColumns(30), 2);
  assert.equal(tableColumns(36), 3);
  // with the height known: one column while everything fits, then as few as fit, at most three
  assert.equal(tableColumns(14, 18), 1);
  assert.equal(tableColumns(18, 18), 1);
  assert.equal(tableColumns(19, 18), 2);
  assert.equal(tableColumns(60, 10), 3);
  assert.deepEqual(splitColumns([1, 2, 3, 4, 5], 2), [[1, 2, 3], [4, 5]]);
  assert.deepEqual(splitColumns([], 3), [[], [], []]);
});

import {validateSignup, validateSignupField} from "../ui/signupValidation";

test("signup validation gives Croatian messages per field", () => {
  const ok = {username: "marko", password: "tajna1", confirm: "tajna1", email: "m@x.hr", first_name: "Marko", last_name: "Marković", birth_date: "1990-01-01"};
  assert.deepEqual(validateSignup(ok), {});
  assert.equal(validateSignupField("confirm", {...ok, confirm: "x"}), "Lozinke se ne podudaraju.");
  assert.equal(validateSignupField("username", {...ok, username: "ab"}), "Najmanje 3 znaka.");
  assert.equal(validateSignupField("email", {...ok, email: "nope"}), "Neispravan email.");
  assert.equal(validateSignupField("password", {...ok, password: "123"}), "Najmanje 5 znakova.");
  assert.equal(Object.keys(validateSignup({...ok, birth_date: ""})).join(), "birth_date");
});

test("Croatian plural forms", () => {
  const stol = (n: number) => `${n} ${plural(n, "stol", "stola", "stolova")}`;
  assert.equal(stol(1), "1 stol");
  assert.equal(stol(3), "3 stola");
  assert.equal(stol(5), "5 stolova");
  assert.equal(stol(11), "11 stolova");
  assert.equal(stol(12), "12 stolova");
  assert.equal(stol(21), "21 stol");
  assert.equal(stol(24), "24 stola");
  // 0 and 11–14 take the many form; the last digit decides after that, also past 100
  assert.equal(stol(0), "0 stolova");
  assert.equal(stol(13), "13 stolova");
  assert.equal(stol(14), "14 stolova");
  assert.equal(stol(22), "22 stola");
  assert.equal(stol(101), "101 stol");
  assert.equal(stol(111), "111 stolova");
  assert.equal(stol(112), "112 stolova");
});

test("count() puts the number before its noun in the right form", () => {
  assert.deepEqual([1, 2, 5].map((n) => count(n, NOUN.ekipa)), ["1 ekipa", "2 ekipe", "5 ekipa"]);
  assert.deepEqual([1, 2, 5, 21].map((n) => count(n, NOUN.igrač)), ["1 igrač", "2 igrača", "5 igrača", "21 igrač"]);
  assert.deepEqual([1, 3, 12].map((n) => count(n, NOUN.bod)), ["1 bod", "3 boda", "12 bodova"]);
  assert.deepEqual([1, 2, 5].map((n) => count(n, NOUN.pušačkiStol)), ["1 pušački stol", "2 pušačka stola", "5 pušačkih stolova"]);
  assert.deepEqual([1, 2, 5].map((n) => `u ${count(n, NOUN.ekipaLoc)}`), ["u 1 ekipi", "u 2 ekipe", "u 5 ekipa"]);
  assert.deepEqual([1, 4, 7].map((n) => count(n, NOUN.ekipaNeIgra)), ["1 ekipa ne igra", "4 ekipe ne igraju", "7 ekipa ne igra"]);
  assert.equal(count(0, NOUN.pobjeda), "0 pobjeda");
  assert.equal(count(3, NOUN.znak), "3 znaka");
});

test("the load-more button names how many are left, in the noun's form", () => {
  assert.deepEqual([1, 2, 5].map((n) => loadMoreLabel(n, NOUN.ekipa)), [
    "Učitaj još · još 1 ekipa",
    "Učitaj još · još 2 ekipe",
    "Učitaj još · još 5 ekipa",
  ]);
  assert.deepEqual([1, 2, 5, 21].map((n) => loadMoreLabel(n, NOUN.igrač)), [
    "Učitaj još · još 1 igrač",
    "Učitaj još · još 2 igrača",
    "Učitaj još · još 5 igrača",
    "Učitaj još · još 21 igrač",
  ]);
});

import {combineDateAndTime} from "../dates";

test("a match's date and time of day combine into one timestamp", () => {
  const date = new Date("2026-10-04T00:00:00.000Z");
  const time = new Date("1970-01-01T19:42:05.120Z");
  assert.equal(combineDateAndTime(date, time)?.toISOString(), "2026-10-04T19:42:05.120Z");
  assert.equal(combineDateAndTime(date, null), null);
  assert.equal(combineDateAndTime(null, time)?.toISOString(), time.toISOString());
});

test("a place's tone: playing beats mine, mine beats the top three, and Rejting has no top three", () => {
  const row = (rank: number, live = false, highlight = false) => ({rank, live, highlight});
  assert.equal(rankTone(row(1, true, true), {teams: true}), "live");
  assert.equal(rankTone(row(5, true), {teams: true}), "live");
  assert.equal(rankTone(row(2, false, true), {teams: true}), "me");
  assert.equal(rankTone(row(3), {teams: true}), "top");
  assert.equal(rankTone(row(4), {teams: true}), "plain");
  // Rejting: the first places look like the rest, the player's own row is still navy
  assert.equal(rankTone(row(1), {teams: false}), "plain");
  assert.equal(rankTone(row(1, false, true), {teams: false}), "me");
});

test("the bye is a table: Novo kolo, Skica, Dnevni poredak and the tournament's Kolo count its table too (DECISIONS 106)", () => {
  // 25 teams: 12 tables and the bye's, "13 stolova" everywhere
  const tables = Array.from({length: 12}, (_, i) => ({id: i + 1, table: i + 1, smoking: false, team1: {id: 2 * i + 1, name: `E${2 * i + 1}`}, team2: {id: 2 * i + 2, name: `E${2 * i + 2}`}}));
  const bye = {id: 13, table: 13, smoking: false, team1: {id: 25, name: "E25"}, team2: {id: BYE_TEAM_ID, name: "Bye"}};
  const rows = draftTableRows({roundNumber: 1, letter: "A", status: "DRAFT", publishedAt: null, id: 1, tables: [...tables, bye]});
  assert.equal(rows.length, 13);
  assert.equal(tableCount(rows), 13);
  assert.equal(count(tableCount(rows), NOUN.stol), "13 stolova");
  assert.equal(rows[12].table, 13);
  // Novo kolo promises the same before the Skica is made: a table per two teams, and one for the bye
  assert.equal(tablesFor(25), 13);
  assert.equal(tablesFor(24), 12);
  assert.equal(tablesFor(0), 0);
  // a published round with its bye, as Dnevni poredak and the tournament's Kolo read it: the bye's table is done
  const published = toTableRows([...rounds, {id: 14, table_number: 5, team1_id: 9, team2_id: BYE_TEAM_ID, team1: {team_name: "Slavonci"}, team2: {team_name: "Bye"}, team1_wins: 2, team2_wins: 0, active: false, open: false}]);
  assert.equal(published.length, 5);
  assert.equal(tableCount(published), 5);
  // tables 1 and 3 are closed, and the bye's table is done from the start
  assert.deepEqual(koloProgress(published), {tables: 5, done: 3});
  assert.equal(published.find((r) => r.bye)?.done, true);
});

test("a tournament table that ended unplayed (Preskočen, Nedolazak) carries its state's word for the card; one out of time was played and has none, as any other", () => {
  const base = {team1_id: 1, team2_id: 2, team1: {team_name: "A"}, team2: {team_name: "B"}, team1_wins: 0, team2_wins: 0, active: false, open: false};
  const [skipped, noShow, done, live, late] = toTableRows([
    {...base, id: 1, table_number: 1, state: {kind: "skipped", label: "Preskočen"}},
    {...base, id: 2, table_number: 2, team1_wins: 2, state: {kind: "no_show", label: "Nedolazak"}},
    {...base, id: 3, table_number: 3, team1_wins: 2, state: {kind: "done", label: "Gotovo"}},
    {...base, id: 4, table_number: 4, active: true, open: true, state: {kind: "live", label: "Uživo"}},
    {...base, id: 5, table_number: 5, team1_wins: 1, state: {kind: "time_expired", label: "Vrijeme isteklo"}},
  ]);
  assert.equal(skipped.mark, "Preskočen");
  assert.equal(noShow.mark, "Nedolazak");
  assert.equal(late.mark, null);
  assert.equal(done.mark, null);
  assert.equal(live.mark, null);
  // a league table has no state
  assert.equal(toTableRows([{...base, id: 6, table_number: 6}])[0].mark, null);
});

test("a playoff table's head on the phone: the game being played, and in the last round which match it is (FP4, FP5)", () => {
  const [closed, live] = toTableRows(rounds.map((r) => ({...r, playoff: {slot: 1, name: "1/4 finala", best_of: 3}})));
  assert.equal(tableHeading(live), "Stol 2 · 2. partija");
  assert.equal(tableHeading(closed), "Stol 1");
  // Finale and Za 3. mjesto in one Kolo: each table says which, with its games
  const last = toTableRows(rounds.slice(0, 2).map((r) => ({...r, playoff: r.table_number === 1 ? {slot: 1, name: "Finale", best_of: 5} : {slot: 2, name: "Za 3. mjesto", best_of: 1}})));
  assert.deepEqual(last.map(tableHeading), ["Stol 1 · Finale · do 3 pobjede", "Stol 2 · Za 3. mjesto · 1 partija"]);
  // a Swiss table: the number alone
  assert.equal(tableHeading(toTableRows(rounds)[1]), "Stol 2");
});
