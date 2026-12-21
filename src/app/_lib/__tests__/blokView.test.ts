import assert from "node:assert/strict";
import {test} from "node:test";
import {
  bySeriesPlayed,
  continueHref,
  historyItems,
  latestOpen,
  longDate,
  miViReplaceNote,
  newSeriesHref,
  orderOpponents,
  orderRoster,
  sayingIndex,
  seriesHref,
  settingsLabel,
  shortDate,
  sideInitials,
  statLead,
  suggestLineup,
  tallyLeader,
  viewerSideOf,
  zagrebDayNumber,
} from "@/app/_lib/blok/view";

// What Trešeta blok's screens show: the rows' dates and settings, a side's initials, the navy card's partija, the order
// of Serije, Povijest's months and dividers, and the saying of the day taking turns (REDESIGN_PLAN.md answers 18, 43, 44)

const NOW = new Date("2026-11-30T10:00:00Z");

test("a row's date drops the year only within this year, in Zagreb's day", () => {
  assert.equal(shortDate(new Date("2026-11-15T18:00:00Z"), NOW), "15.11.");
  assert.equal(shortDate(new Date("2025-12-27T18:00:00Z"), NOW), "27.12.2025.");
  // 23:30 UTC on 15.11. is already 16.11. in Zagreb
  assert.equal(shortDate(new Date("2026-11-15T23:30:00Z"), NOW), "16.11.");
  // Treseta's targets and its serija without zvanja (Bela: "1001 · sa zvanjima", "701 · samo Bela")
  assert.equal(settingsLabel(41, true), "41 · sa zvanjima");
  assert.equal(settingsLabel(31, false), "31 · bez zvanja");
  // Treseta's Kraj partije: "na prolaz" is said, "s ovim dosta" (the usual) isn't
  assert.equal(settingsLabel(51, true, "NA_PROLAZ"), "51 · sa zvanjima · na prolaz");
  assert.equal(settingsLabel(41, true, "S_OVIM_DOSTA"), "41 · sa zvanjima");
});

test("a side's initials skip the small words of a team's name", () => {
  assert.equal(sideInitials("Dalmatinci"), "DA");
  assert.equal(sideInitials("Ivan i Marko"), "IM");
  assert.equal(sideInitials("Asovi iz Dubrave"), "AD");
  assert.equal(sideInitials("Bela s Pantovčaka"), "BP");
  assert.equal(sideInitials("Mi"), "Mi");
});

test("the side ahead in a tally and the bigger number of a stat take their side's colour; level numbers stay plain", () => {
  assert.equal(tallyLeader([7, 5]), 0);
  assert.equal(tallyLeader([3, 4]), 1);
  assert.equal(tallyLeader([4, 4]), null);
  assert.equal(statLead([120, 40]), 0);
  assert.equal(statLead([1, 2]), 1);
  assert.equal(statLead([1, 1]), null);
});

test("the navy card is the unfinished partija played last; Serije go newest played first", () => {
  const rows = [
    {id: 1, lastPlayedAt: "2026-11-15T20:00:00Z", open: {playedAt: "2026-11-15T20:00:00Z"}},
    {id: 2, lastPlayedAt: "2026-11-28T20:00:00Z", open: null},
    {id: 3, lastPlayedAt: "2026-11-20T20:00:00Z", open: {playedAt: "2026-11-20T20:00:00Z"}},
  ];
  assert.equal(latestOpen(rows)?.id, 3);
  assert.equal(latestOpen([{open: null}]), null);
  assert.deepEqual(
    bySeriesPlayed(rows).map((r) => r.id),
    [2, 3, 1]
  );
});

test("Povijest goes by month, newest first, with Nova serija under each serija's first partija", () => {
  const games = [
    {id: 1, seriesId: 10, finishedAt: "2025-12-27T20:00:00Z", first: true},
    {id: 2, seriesId: 11, finishedAt: "2026-11-11T20:00:00Z", first: true},
    {id: 3, seriesId: 11, finishedAt: "2026-11-13T20:00:00Z", first: false},
  ];
  const items = historyItems(games, NOW).map((i) => (i.kind === "game" ? i.game.id : i.kind === "month" ? i.label : "—"));
  assert.deepEqual(items, ["Studeni", 3, 2, "—", "Prosinac 2025.", 1]);
});

test("the saying of the day changes at midnight in Zagreb and starts again after the last", () => {
  const evening = new Date("2026-11-30T22:30:00Z"); // 23:30 in Zagreb
  const night = new Date("2026-11-30T23:30:00Z"); // 00:30 the next day in Zagreb
  assert.equal(zagrebDayNumber(night) - zagrebDayNumber(evening), 1);
  const today = sayingIndex(3, evening)!;
  assert.equal(sayingIndex(3, night), (today + 1) % 3);
  const in3days = new Date(evening.getTime() + 3 * 86_400_000);
  assert.equal(sayingIndex(3, in3days), today);
  assert.equal(sayingIndex(0, evening), null);
});

test("a viewer plays on the side of their own team", () => {
  assert.equal(viewerSideOf([5, 9], [9, 12]), 2);
  assert.equal(viewerSideOf([5, 9], [5]), 1);
  assert.equal(viewerSideOf([5, 9], [5, 9]), 1);
});

test("the shared result's date reads as in Croatian", () => {
  assert.equal(longDate(new Date("2026-11-17T20:00:00Z")), "17. studenoga 2026.");
});

test("Nastavi seriju opens Mi · Vi, a team serija's unfinished partija, or Tko igra for its next partija", () => {
  assert.equal(continueHref({kind: "MI_VI", id: 3, open: null}), "/blok/mi-vi");
  assert.equal(continueHref({kind: "TEAMS", id: 3, open: {gameId: 41}}), "/blok/partija/41");
  assert.equal(continueHref({kind: "TEAMS", id: 3, open: null}), "/blok/serija/3");
});

test("a serija's row on Blok opens its last partija's win screen, not a new partija; an unfinished partija goes on", () => {
  // nothing unfinished: the win screen of the last finished partija (DECISIONS 125)
  assert.equal(seriesHref({kind: "TEAMS", id: 3, open: null, lastGameId: 40}), "/blok/partija/40");
  assert.equal(seriesHref({kind: "MI_VI", id: 7, open: null, lastGameId: 12}), "/blok/mi-vi/rezultat");
  // a guest's Mi · Vi on the phone: its partije have no id
  assert.equal(seriesHref({kind: "MI_VI", id: 0, open: null, lastGameId: 0}), "/blok/mi-vi/rezultat");
  // a partija with a hand in it is played on
  assert.equal(seriesHref({kind: "TEAMS", id: 3, open: {gameId: 41}, lastGameId: 40}), "/blok/partija/41");
  assert.equal(seriesHref({kind: "MI_VI", id: 7, open: {gameId: 13}, lastGameId: 12}), "/blok/mi-vi");
  // nothing finished yet: as Nastavi seriju
  assert.equal(seriesHref({kind: "TEAMS", id: 3, open: null, lastGameId: null}), "/blok/serija/3");
  assert.equal(seriesHref({kind: "MI_VI", id: 7, open: null, lastGameId: null}), "/blok/mi-vi");
});

test("Nova serija on the win screen keeps the settings: Mi · Vi's own, or the same two teams with the viewer's first", () => {
  const teams = {kind: "TEAMS", target: 701, declarations: false, sides: [{teamId: 5}, {teamId: 9}] as [{teamId: number}, {teamId: number}]};
  assert.equal(newSeriesHref({...teams, viewerSide: 1}), "/blok/ekipe?korak=postavke&ekipa1=5&ekipa2=9&do=701&zvanja=0");
  assert.equal(newSeriesHref({...teams, viewerSide: 2}), "/blok/ekipe?korak=postavke&ekipa1=9&ekipa2=5&do=701&zvanja=0");
  assert.equal(newSeriesHref({kind: "MI_VI", target: 501, declarations: true, viewerSide: 1, sides: [{teamId: null}, {teamId: null}]}), "/blok/mi-vi/nova?do=501&zvanja=1");
  // Tko miješa: a serija dealt ulijevo keeps its direction; udesno is the default and isn't written
  assert.equal(newSeriesHref({...teams, viewerSide: 1, dealDir: -1}), "/blok/ekipe?korak=postavke&ekipa1=5&ekipa2=9&do=701&zvanja=0&smjer=-1");
  assert.equal(newSeriesHref({kind: "MI_VI", target: 501, declarations: true, dealDir: -1, viewerSide: 1, sides: [{teamId: null}, {teamId: null}]}), "/blok/mi-vi/nova?do=501&zvanja=1&smjer=-1");
  assert.equal(newSeriesHref({kind: "MI_VI", target: 501, declarations: true, dealDir: 1, viewerSide: 1, sides: [{teamId: null}, {teamId: null}]}), "/blok/mi-vi/nova?do=501&zvanja=1");
  // Treseta's Kraj partije: a serija na prolaz keeps it; "s ovim dosta" is the default and isn't written
  assert.equal(newSeriesHref({...teams, viewerSide: 1, matchEnd: "NA_PROLAZ", dealDir: -1}), "/blok/ekipe?korak=postavke&ekipa1=5&ekipa2=9&do=701&zvanja=0&kraj=prolaz&smjer=-1");
  assert.equal(newSeriesHref({kind: "MI_VI", target: 41, declarations: true, matchEnd: "S_OVIM_DOSTA", viewerSide: 1, sides: [{teamId: null}, {teamId: null}]}), "/blok/mi-vi/nova?do=41&zvanja=1");
});

// Tko igra ovu partiju?: players 1–4 in the viewer's team (1 is the viewer), 5–8 in the other
test("Tko igra suggests the last partija's players while both are still in their team", () => {
  const last = [
    {playerId: 3, side: 1 as const},
    {playerId: 4, side: 1 as const},
    {playerId: 7, side: 2 as const},
    {playerId: 8, side: 2 as const},
  ];
  assert.deepEqual(suggestLineup([[1, 2, 3, 4], [5, 6, 7, 8]], last, 1, 1), [[3, 4], [7, 8]]);
  // 8 left the other team: that side takes its first two again
  assert.deepEqual(suggestLineup([[1, 2, 3, 4], [5, 6, 7]], last, 1, 1), [[3, 4], [5, 6]]);
});

test("without a last partija Tko igra suggests the viewer and their team's first player against the other team's first two", () => {
  assert.deepEqual(suggestLineup([[2, 1, 3], [5, 6, 7]], [], 1, 1), [[1, 2], [5, 6]]);
  // the viewer plays on side 2
  assert.deepEqual(suggestLineup([[5, 6, 7], [2, 1, 3]], [], 1, 2), [[5, 6], [1, 2]]);
});

test("a player of both teams is suggested on the viewer's side only, and the other side takes its next player", () => {
  // 2 plays for both teams
  assert.deepEqual(suggestLineup([[1, 2], [2, 6, 7]], [], 1, 1), [[1, 2], [6, 7]]);
});

test("a team's players are offered founders first, then by name", () => {
  const players = [
    {id: 4, name: "Zoran Zec"},
    {id: 9, name: "Ante Babić"},
    {id: 2, name: "Ivan Horvat"},
    {id: 7, name: "Čedo Čolić"},
  ];
  assert.deepEqual(
    orderRoster(players, [2, 4]).map((p) => p.id),
    [2, 4, 9, 7]
  );
});

test("Kreni over Mi · Vi says it replaces the old one only when that one was played", () => {
  const view = (games: number, hands: number, tally: [number, number]) => ({series: {games, tally}, hands: Array.from({length: hands})});
  assert.equal(miViReplaceNote(null), null);
  assert.equal(miViReplaceNote(view(0, 0, [0, 0])), null);
  assert.equal(miViReplaceNote(view(0, 2, [0, 0])), "Kreni počinje novi Mi · Vi od 0 : 0 umjesto 0 : 0.");
  assert.equal(miViReplaceNote(view(3, 0, [2, 1])), "Kreni počinje novi Mi · Vi od 0 : 0 umjesto 2 : 1.");
});

test("the opponents the team has played come first, the latest first, then the others A–Ž", () => {
  const teams = [
    {id: 1, name: "Zagorci"},
    {id: 2, name: "Asovi"},
    {id: 3, name: "Čakavci"},
    {id: 4, name: "Baje"},
  ];
  const pairs = [
    {a: 9, b: 3, lastPlayedAt: "2026-11-10T20:00:00Z"},
    {a: 9, b: 1, lastPlayedAt: "2026-11-20T20:00:00Z"},
    // another of the player's teams played Baje: not this team's opponent history
    {a: 8, b: 4, lastPlayedAt: "2026-11-25T20:00:00Z"},
  ];
  assert.deepEqual(
    orderOpponents(teams, pairs, 9).map((t) => t.name),
    ["Zagorci", "Čakavci", "Asovi", "Baje"]
  );
});
