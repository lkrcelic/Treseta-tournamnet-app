import assert from "node:assert/strict";
import {test} from "node:test";
import {BYE_TEAM_ID} from "@/app/_lib/bye";
import {TableRow} from "@/app/_lib/ui/tables";
import {heroOf, leaguePoints, leagueGroups, leagueRows, myGames, nightFacts, outcomeOf, placeIn, recordLabel, seasonLine, shortDate, totalsOf, tournamentGames, tournamentRows, tournamentWinnerLine, type RankedLine} from "@/app/_lib/ui/zavrseno";

// Završeno natjecanje (canvas NZ T1–T2, L1–L4, MP1–MP2; DECISIONS 176)

const line = (id: number, name: string, w: number, d: number, l: number, diff: number): RankedLine => ({
  team_id: id,
  team: {team_name: name},
  rounds_played: w + d + l,
  wins: w,
  draws: d,
  losses: l,
  point_difference: diff,
  score: w * 2 + d,
  players: [`${name} A`, `${name} B`],
});

const night = [line(1, "Žabe", 5, 0, 0, 344), line(2, "Kumovi", 4, 0, 1, 301), line(3, "Stari mački", 4, 0, 1, 120), line(7, "Ivan & Marko", 3, 0, 2, 86), line(9, "Došli kasno", 0, 0, 0, 0)];

test("the navy card: the player's team when it played, its place of the teams that played", () => {
  const hero = heroOf(night, 7, 9);
  assert.ok(hero && hero.kind === "mine");
  assert.equal(hero.place, 4);
  // "od N" as Dnevni poredak lists them: the team that came and played nothing too
  assert.equal(hero.of, 5);
  assert.deepEqual(hero.record, {wins: 3, draws: 0, losses: 2});
  assert.equal(hero.diff, 86);
  assert.equal(hero.rating, 9);
});

test("the navy card: the winner with the 2nd and 3rd when the player's team didn't play (or has none)", () => {
  for (const team of [9, 42, null]) {
    const hero = heroOf(night, team);
    assert.ok(hero && hero.kind === "winner", String(team));
    assert.equal(hero.winner.team, "Žabe");
    assert.deepEqual(hero.winner.players, ["Žabe A", "Žabe B"]);
    assert.deepEqual(
      hero.podium.map((p) => [p.place, p.team]),
      [
        [2, "Kumovi"],
        [3, "Stari mački"],
      ]
    );
  }
});

test("the navy card: nothing before anything is played, and the bye never counts", () => {
  assert.equal(heroOf([line(9, "Došli kasno", 0, 0, 0, 0)], 9), null);
  const withBye = [line(BYE_TEAM_ID, "Bye", 2, 0, 0, 0), ...night];
  const hero = heroOf(withBye, null);
  assert.ok(hero && hero.kind === "winner");
  assert.equal(hero.winner.team, "Žabe");
  assert.equal(placeIn(withBye, 7), 4);
});

test("league points are wins × 2 + draws (the user, 17.12.), P-N-I as 44-2-14", () => {
  assert.equal(leaguePoints({wins: 44, draws: 2, losses: 14}), 90);
  assert.equal(recordLabel({wins: 44, draws: 2, losses: 14}), "44-2-14");
});

test("tournament rows: Moje partije only for a team that played; Statistika is off; the place opens its map", () => {
  const base = {id: 5, teams: 24, winner: "Žabe", place: {name: "Lanterna", url: "https://maps.example/l"}};
  const played = tournamentRows({...base, myPlace: 3, myRecord: {wins: 4, draws: 0, losses: 1}, myKolos: 5});
  assert.deepEqual(
    played.map((r) => r.title),
    ["Poredak turnira", "Rezultati kola", "Moje partije", "Statistika", "Ekipe", "Lanterna"]
  );
  assert.equal(played[0].sub, "Pobjednik Žabe · vi ste 3.");
  assert.equal(played[2].sub, "5 kola · 4 pobjede, 1 poraz");
  // Rezultati kola is Poredak i rezultati opened at Kolo 1 (DECISIONS 176), Ekipe the tournament's teams
  assert.equal(played[0].href, "/turniri/5/poredak");
  assert.equal(played[1].href, "/turniri/5/poredak?kolo=1");
  assert.equal(played[4].href, "/turniri/5/ekipe");
  assert.equal(played[2].href, "/turniri/5/moje-partije");
  const stats = played.find((r) => r.key === "statistika");
  assert.equal(stats?.href, null);
  assert.equal(stats?.soon, true);
  assert.equal(stats?.sub, "Uskoro dolazi");
  assert.equal(played[5].external, true);
  const watched = tournamentRows({...base, myPlace: null, myRecord: null, myKolos: 0, place: null});
  assert.deepEqual(
    watched.map((r) => r.title),
    ["Poredak turnira", "Rezultati kola", "Statistika", "Ekipe"]
  );
  assert.equal(watched[0].sub, "24 ekipe");
});

const leagueBase = {leagueId: 3, date: "2026-11-12", teams: 18, leader: "Kumovi", nightsPlayed: 7, nightsTotal: 12, nextNight: "2026-11-19", lastNight: "2026-12-17"};

test("league rows while it runs: Moje partije whenever the league is the player's, Raspored the next night", () => {
  const mine = leagueRows({...leagueBase, ended: false, myTeamId: 7, myOverallPlace: 8, myGames: {count: 35, wins: 21}});
  assert.deepEqual(
    mine.map((r) => r.title),
    ["Ukupni poredak", "Okupljanja", "Statistika", "Moje partije", "Ekipe", "Raspored"]
  );
  assert.equal(mine[0].sub, "Vi ste 8. · vodi Kumovi");
  assert.equal(mine[1].href, "/league/3/daily-standings?date=2026-11-12");
  assert.equal(mine[3].sub, "35 partija · 21 pobjeda");
  assert.equal(mine[3].href, "/league/3/moje-partije");
  assert.equal(mine[5].sub, "Sljedeća večer ČET 19.11.");
  const theirs = leagueRows({...leagueBase, ended: false, myTeamId: null, myOverallPlace: null, myGames: null});
  assert.ok(!theirs.some((r) => r.title === "Moje partije"));
  assert.equal(theirs[0].sub, "Vodi Kumovi · 7 od 12 večeri");
});

test("league rows once it is over: the final table, Raspored has every night", () => {
  const rows = leagueRows({...leagueBase, ended: true, nextNight: null, myTeamId: 7, myOverallPlace: 8, myGames: {count: 58, wins: 33}});
  assert.equal(rows[0].sub, "Konačni poredak · vi ste 8.");
  assert.equal(rows.find((r) => r.key === "raspored")?.sub, "Svih 12 večeri · zadnja ČET 17.12.");
  assert.ok(rows.some((r) => r.title === "Moje partije"));
  const theirs = leagueRows({...leagueBase, ended: true, nextNight: null, myTeamId: null, myOverallPlace: null, myGames: null});
  assert.equal(theirs[0].sub, "Konačni poredak · 18 ekipa");
});

test("shortDate writes the weekday as the date tile does", () => {
  assert.equal(shortDate("2026-12-17"), "ČET 17.12.");
  assert.equal(shortDate("2026-11-15"), "NED 15.11.");
});

const table = (over: Partial<TableRow> & {kolo: number; date?: string}): TableRow & {kolo: number; date: string} => ({
  id: over.kolo * 10,
  table: 1,
  teamA: "Ivan & Marko",
  teamB: "Kumovi",
  teamAId: 7,
  teamBId: 2,
  winsA: 1,
  winsB: 0,
  live: false,
  done: true,
  pointsA: null,
  pointsB: null,
  diffA: 64,
  diffB: -64,
  mine: false,
  started: true,
  bye: false,
  smoking: false,
  date: "2026-11-12",
  ...over,
});

test("a table's outcome for the team: won, lost, or drawn (1 : 1, 2 : 2; never 0 : 0)", () => {
  assert.equal(outcomeOf(table({kolo: 1}), 7), "pobjeda");
  assert.equal(outcomeOf(table({kolo: 1}), 2), "poraz");
  assert.equal(outcomeOf(table({kolo: 1, winsA: 1, winsB: 1}), 7), "nerijeseno");
});

test("Moje partije: only closed tables of the team, no bye, by Kolo; totals with the team's own difference", () => {
  const rows = [
    table({kolo: 3, teamA: "Žabe", teamAId: 1, teamB: "Ivan & Marko", teamBId: 7, winsA: 1, winsB: 0, diffA: 38, diffB: -38}),
    table({kolo: 1}),
    table({kolo: 2, teamA: "Pikači", teamAId: 4, teamB: "Kumovi", teamBId: 2}),
    table({kolo: 4, teamB: "Bye", teamBId: BYE_TEAM_ID, bye: true, diffA: null, diffB: null}),
    table({kolo: 5, done: false, live: true, diffA: null, diffB: null}),
    table({kolo: 6, winsA: 1, winsB: 1, diffA: 12, diffB: -12}),
  ];
  const games = myGames(rows, 7);
  assert.deepEqual(
    games.map((g) => [g.kolo, g.outcome]),
    [
      [1, "pobjeda"],
      [3, "poraz"],
      [6, "nerijeseno"],
    ]
  );
  assert.ok(games.every((g) => !g.mine), "no table is drawn as the cream 'my table'");
  assert.deepEqual(totalsOf(games, 7), {wins: 1, draws: 1, losses: 1, diff: 64 - 38 + 12});
});

test("Moje partije of a league: one group a night, newest first, its ordinal among the nights played", () => {
  const rows = [table({kolo: 1, date: "2026-11-05"}), table({kolo: 2, date: "2026-11-05", winsA: 0, winsB: 1, diffA: -20, diffB: 20}), table({kolo: 1, date: "2026-11-12"})];
  const groups = leagueGroups({tables: rows, teamId: 7, nights: ["2026-10-29", "2026-11-05", "2026-11-12"], placeName: () => "Caffe Zvono"});
  assert.deepEqual(
    groups.map((g) => [g.date, g.title, g.sub, recordLabel(g.record), g.diff]),
    [
      ["2026-11-12", "3. okupljanje", "Caffe Zvono · 1 kolo", "1-0-0", 64],
      ["2026-11-05", "2. okupljanje", "Caffe Zvono · 2 kola", "1-0-1", 44],
    ]
  );
});

test("a night's facts: its gathering among the nights played, nights played up to tonight, the next and the last night", () => {
  const nights = [
    {date: "2026-11-05", rounds: 6},
    {date: "2026-11-19", rounds: 0}, // no Kolo published: not a gathering
    {date: "2026-11-12", rounds: 5},
    {date: "2026-11-26", rounds: 0},
    {date: "2026-12-03", rounds: 0},
  ];
  assert.deepEqual(nightFacts(nights, "2026-11-12", "2026-11-20"), {ordinal: 2, nightsPlayed: 2, nightsTotal: 5, nextNight: "2026-11-26", lastNight: "2026-12-03"});
  // a date with no Kolo isn't a gathering; after the last night there is no next one
  assert.deepEqual(nightFacts(nights, "2026-11-19", "2026-12-10"), {ordinal: 0, nightsPlayed: 2, nightsTotal: 5, nextNight: null, lastNight: "2026-12-03"});
  assert.deepEqual(nightFacts([], "2026-11-12", "2026-11-20"), {ordinal: 0, nightsPlayed: 0, nightsTotal: 0, nextNight: null, lastNight: null});
});

test("the winner card's season line: the champion once the league is over, otherwise who led after that night", () => {
  assert.deepEqual(seasonLine(true, "Kumovi", "Žabe"), {label: "prvak lige", team: "Žabe"});
  assert.deepEqual(seasonLine(false, "Kumovi", "Žabe"), {label: "ukupno vodi", team: "Kumovi"});
  assert.deepEqual(seasonLine(true, "Kumovi", null), {label: "ukupno vodi", team: "Kumovi"});
  assert.equal(seasonLine(false, null, "Žabe"), null);
});

test("a tournament's Moje partije: the team's closed tables of published Kolos, by Kolo, without the bye", () => {
  const table = (id: number, t1: number, t2: number, w1: number, w2: number, open = false) => ({
    id,
    table_number: id,
    team1_id: t1,
    team2_id: t2,
    team1: {team_name: `E${t1}`},
    team2: {team_name: `E${t2}`},
    team1_wins: w1,
    team2_wins: w2,
    open,
    matches: [{player_pair1_score: w1 > w2 ? 500 : 300, player_pair2_score: w1 > w2 ? 300 : 500}],
  });
  const results = {
    my_team_id: 7,
    kolos: [
      {number: 2, published: true, tables: [table(21, 3, 7, 0, 2), table(22, 4, 5, 2, 0)]},
      {number: 1, published: true, tables: [table(11, 7, 8, 2, 0), table(12, 7, BYE_TEAM_ID, 2, 0)]},
      {number: 3, published: true, tables: [table(31, 7, 9, 1, 0, true)]}, // still open
      {number: 4, published: false, tables: [table(41, 7, 3, 0, 0)]}, // a Skica
    ],
  };
  const games = tournamentGames(results);
  assert.deepEqual(games.map((g) => [g.kolo, g.id, g.outcome]), [[1, 11, "pobjeda"], [2, 21, "pobjeda"]]);
  assert.deepEqual(tournamentGames({...results, my_team_id: null}), []);
});

test("Vaš turnir's footer: the winner and its wins when the team didn't win, nothing for the winner", () => {
  const standings = [{team: {team_name: "Žabe"}, wins: "5"}, {team: {team_name: "Kumovi"}, wins: 4}];
  assert.deepEqual(tournamentWinnerLine(3, standings, 5), {team: "Žabe", text: "5 pobjeda od 5 kola"});
  assert.equal(tournamentWinnerLine(1, standings, 5), null);
  assert.equal(tournamentWinnerLine(2, [], 5), null);
});
