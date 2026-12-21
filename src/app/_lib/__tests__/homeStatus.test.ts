import assert from "node:assert/strict";
import {test} from "node:test";
import {homeState, nextCompetitions, nextListSettled, nightForList, readsEvery30s, type HomeLeague, type HomeTournament} from "@/app/_lib/ui/homeStatus";

// Početna's three statuses on the phone (REDESIGN_PLAN.md package 2): nothing signed up, signed up, being played; and
// the "Sljedeća natjecanja" list under the cards

const TODAY = "2026-11-28";

const league = (over: Partial<HomeLeague> = {}): HomeLeague => ({league_id: 3, active: true, nights: ["2026-11-21", "2026-12-02", "2026-12-09"], ...over});
const tournament = (over: Partial<HomeTournament> = {}): HomeTournament => ({id: 7, date: "2026-12-05", phase: "upcoming", me: {status: "REGISTERED"}, signups_open_now: true, ...over});
const tonight = (over: Partial<NonNullable<HomeLeague["tonight"]>> = {}) => ({night: TODAY, kola: 0, lastKoloOut: false, lastTable: null, ...over});

test("no account, or an account signed up for nothing coming, is status 1", () => {
  assert.equal(homeState({signedIn: false, today: TODAY, leagues: [league()], tournaments: [tournament()]}).status, 1);
  const none = homeState({signedIn: true, today: TODAY, leagues: [], tournaments: [tournament({me: null})]});
  assert.deepEqual(none, {status: 1, live: null, cards: []});
});

test("a league whose nights are all past, a finished or cancelled tournament, or one whose day passed unstarted gives no card", () => {
  const s = homeState({
    signedIn: true,
    today: TODAY,
    leagues: [league({nights: ["2026-11-14", "2026-11-21"]})],
    tournaments: [tournament({phase: "finished", date: "2026-11-20"}), tournament({id: 8, phase: "cancelled"}), tournament({id: 9, date: "2026-11-27"})],
  });
  assert.equal(s.status, 1);
});

test("signed up for a league night and a tournament is status 2, a card each, the nearest first", () => {
  const s = homeState({signedIn: true, today: TODAY, leagues: [league()], tournaments: [tournament({date: "2026-11-30"})]});
  assert.equal(s.status, 2);
  assert.deepEqual(
    s.cards.map((c) => (c.kind === "league" ? `liga ${c.night}` : `turnir ${c.tournament.date}`)),
    ["turnir 2026-11-30", "liga 2026-12-02"],
  );
});

test("a tournament on the waiting list is the player's card too", () => {
  const s = homeState({signedIn: true, today: TODAY, leagues: [], tournaments: [tournament({me: {status: "WAITING"}})]});
  assert.equal(s.status, 2);
  assert.equal(s.cards.length, 1);
});

test("tonight's league night before its first Kolo is still a card of status 2 (Potvrdite dolazak), with tonight first", () => {
  const s = homeState({
    signedIn: true,
    today: TODAY,
    leagues: [league({league_id: 5, nights: [TODAY, "2026-12-05"], tonight: tonight()})],
    tournaments: [tournament({date: "2026-11-29"})],
  });
  assert.equal(s.status, 2);
  assert.deepEqual(
    s.cards.map((c) => (c.kind === "league" ? `liga ${c.league.league_id} ${c.night}` : `turnir ${c.tournament.id} ${c.tournament.date}`)),
    [`liga 5 ${TODAY}`, "turnir 7 2026-11-29"],
  );
});

test("the first published Kolo makes tonight's league night status 3, until the team's table of the last Kolo is closed", () => {
  const playing = homeState({signedIn: true, today: TODAY, leagues: [league({nights: [TODAY], tonight: tonight({kola: 1})})], tournaments: []});
  assert.equal(playing.status, 3);
  assert.equal(playing.live?.kind, "league");

  const lastOut = homeState({signedIn: true, today: TODAY, leagues: [league({nights: [TODAY], tonight: tonight({kola: 3, lastKoloOut: true, lastTable: {kolo: [2, 3]}})})], tournaments: []});
  assert.equal(lastOut.status, 3, "the last Kolo is out but the team's table in it isn't closed yet");

  const over = homeState({signedIn: true, today: TODAY, leagues: [league({nights: [TODAY, "2026-12-05"], tonight: tonight({kola: 3, lastKoloOut: true, lastTable: {kolo: [3, 3]}})})], tournaments: []});
  assert.equal(over.status, 2);
  assert.equal(over.live, null);
  // the card left is tonight's (Kraj večeri on it) until the night is over at 08:00
  assert.deepEqual(over.cards.map((c) => (c.kind === "league" ? c.night : "")), [TODAY]);
});

test("a started tournament the player is in (or waits for) is status 3; someone else's started tournament isn't", () => {
  for (const status of ["REGISTERED", "WAITING"] as const) {
    const s = homeState({signedIn: true, today: TODAY, leagues: [league()], tournaments: [tournament({phase: "active", date: TODAY, me: {status}})]});
    assert.equal(s.status, 3, status);
    assert.equal(s.live?.kind, "tournament");
  }
  const notMine = homeState({signedIn: true, today: TODAY, leagues: [league()], tournaments: [tournament({phase: "active", date: TODAY, me: null})]});
  assert.equal(notMine.status, 2);
});

test("a league night and a tournament played at once: the one with the open table, else the tournament", () => {
  const input = {
    signedIn: true,
    today: TODAY,
    leagues: [league({nights: [TODAY], tonight: tonight({kola: 1})})],
    tournaments: [tournament({phase: "active" as const, date: TODAY})],
  };
  assert.equal(homeState(input).live?.kind, "tournament");
  assert.equal(homeState({...input, openTable: "league"}).live?.kind, "league");
  assert.equal(homeState({...input, openTable: "tournament"}).live?.kind, "tournament");
});

test("an open table with nothing played by the rules (a match reopened) still shows its competition as status 3", () => {
  const s = homeState({signedIn: true, today: TODAY, leagues: [league()], tournaments: [], openTable: "league"});
  assert.equal(s.status, 3);
  assert.equal(s.live?.kind, "league");
});

test("an inactive team's league comes after the active ones' on the same day", () => {
  const s = homeState({
    signedIn: true,
    today: TODAY,
    leagues: [league({league_id: 1, active: false, nights: ["2026-12-02"]}), league({league_id: 2, nights: ["2026-12-02"]})],
    tournaments: [],
  });
  assert.deepEqual(
    s.cards.map((c) => (c.kind === "league" ? c.league.league_id : 0)),
    [2, 1],
  );
});

const night = (date: string, time: string | null = "19:30", place = true) => ({date, time, place});

test("Sljedeća natjecanja: tonight's night of another league is coming until its first Kolo is out, then it is played and off the list", () => {
  const before = nextCompetitions({today: TODAY, tournaments: [], otherLeagues: [{league_id: 9, nights: [{date: TODAY, time: "19:30", place: true, played: false}]}]});
  assert.deepEqual(before, [{kind: "league", league_id: 9, night: TODAY}]);
  const played = nextCompetitions({today: TODAY, tournaments: [], otherLeagues: [{league_id: 9, nights: [{date: TODAY, time: "19:30", place: true, played: true}, {date: "2026-12-05", time: "19:30", place: true, played: false}]}]});
  assert.deepEqual(played, [{kind: "league", league_id: 9, night: "2026-12-05"}]);
});

test("Sljedeća natjecanja: open tournaments the player isn't in (one being played with Otvorene prijave too) and every coming league night with its time and place, nearest first, three at most", () => {
  const list = nextCompetitions({
    today: TODAY,
    tournaments: [
      tournament({id: 1, date: "2026-12-12", me: null}),
      tournament({id: 2, date: "2026-12-01", me: null}),
      tournament({id: 3, date: "2026-11-29", me: {status: "REGISTERED"}}),
      tournament({id: 4, date: "2026-11-30", me: null, signups_open_now: false}),
      tournament({id: 5, date: "2026-11-20", me: null, phase: "upcoming"}),
      tournament({id: 6, date: TODAY, me: null, phase: "active"}),
      tournament({id: 8, date: TODAY, me: null, phase: "active", signups_open_now: false}),
    ],
    otherLeagues: [
      // two coming nights of league 9 are each a row (answer 33); the past one isn't
      {league_id: 9, nights: [night("2026-11-21"), night("2026-11-29"), night("2026-11-30")]},
      {league_id: 10, nights: [night("2026-11-21")]},
    ],
  });
  // six candidates (6, league 9 on 29.11. and 30.11., 2, 1); three shown
  assert.deepEqual(list, [
    {kind: "tournament", id: 6, date: TODAY},
    {kind: "league", league_id: 9, night: "2026-11-29"},
    {kind: "league", league_id: 9, night: "2026-11-30"},
  ]);
  assert.equal(nextCompetitions({today: TODAY, tournaments: [], otherLeagues: [{league_id: 9, nights: [night("2026-12-04"), night("2026-12-11")]}, {league_id: 11, nights: [night("2026-12-05")]}]}).length, 3);
});

test("a league night without its time isn't in Sljedeća natjecanja; one without its place is (DECISIONS 223)", () => {
  const list = nextCompetitions({
    today: TODAY,
    tournaments: [],
    otherLeagues: [{league_id: 9, nights: [night("2026-11-29", null), night("2026-11-30", "19:30", false), night("2026-12-01")]}],
  });
  assert.deepEqual(list, [
    {kind: "league", league_id: 9, night: "2026-11-30"},
    {kind: "league", league_id: 9, night: "2026-12-01"},
  ]);
});

test("a league night played at the league's usual time and place counts as having both (its row's time and place, not its own overrides)", () => {
  // the API's night row of a night with no time or place of its own: start_time and location are empty, while `time`
  // and `place` are the league's usual ones
  const usual = {date: "2026-12-02", start_time: null, location: null, time: "19:30", place: {id: 1, name: "Caffe bar Pitanik", address: null, url: null}, rounds: 0};
  assert.deepEqual(nightForList(usual), {date: "2026-12-02", time: "19:30", place: true, played: false});
  assert.deepEqual(nightForList({date: "2026-12-02", start_time: null, location: null, time: null, place: null, rounds: 2}), {date: "2026-12-02", time: null, place: false, played: true});
  const list = nextCompetitions({today: TODAY, tournaments: [], otherLeagues: [{league_id: 9, nights: [nightForList(usual)]}]});
  assert.deepEqual(list, [{kind: "league", league_id: 9, night: "2026-12-02"}]);
});

test("after midnight tonight's league night is still played until 08:00: the night, not the calendar day, decides (DECISIONS #104)", () => {
  // 00:35 on 29.11.: the calendar day is the 29th, the league night still the 28th
  const leagues = [league({nights: ["2026-11-28", "2026-12-05"], tonight: {night: "2026-11-28", kola: 2, lastKoloOut: false, lastTable: null}})];
  const played = homeState({signedIn: true, today: "2026-11-29", night: "2026-11-28", leagues, tournaments: []});
  assert.equal(played.status, 3);
  assert.equal(played.live?.kind === "league" ? played.live.night : null, "2026-11-28");
  // read by the calendar day alone it would be over, with only next week's card left
  const byDay = homeState({signedIn: true, today: "2026-11-29", leagues, tournaments: []});
  assert.equal(byDay.status, 2);
  // and a night of another league tonight still counts for Sljedeća natjecanja until 08:00
  const list = nextCompetitions({today: "2026-11-29", night: "2026-11-28", tournaments: [], otherLeagues: [{league_id: 9, nights: [night("2026-11-28")]}]});
  assert.deepEqual(list, [{kind: "league", league_id: 9, night: "2026-11-28"}]);
});

test("after midnight, until 08:00, yesterday's tournament that hasn't started is still the player's card and still open to sign up (as in Natjecanja, the user 30.11.)", () => {
  // 01:30 on 29.11.: the tournament of the 28th, Kolo 1 not yet out
  const late = tournament({date: "2026-11-28"});
  const s = homeState({signedIn: true, today: "2026-11-29", night: "2026-11-28", leagues: [], tournaments: [late]});
  assert.deepEqual(s.cards.map((c) => c.kind), ["tournament"]);
  assert.equal(readsEvery30s(s, "2026-11-29", "2026-11-28"), true);
  const open = nextCompetitions({today: "2026-11-29", night: "2026-11-28", tournaments: [tournament({date: "2026-11-28", me: null})], otherLeagues: []});
  assert.deepEqual(open, [{kind: "tournament", id: 7, date: "2026-11-28"}]);
  // from 08:00 (the night is the 29th) its day has passed
  assert.equal(homeState({signedIn: true, today: "2026-11-29", night: "2026-11-29", leagues: [], tournaments: [late]}).status, 1);
});

test("Početna reads everything again every 30 s while a competition is played or on the day of one of its cards, and not on other days", () => {
  // status 3
  assert.equal(readsEvery30s({status: 3, cards: []}, TODAY, TODAY), true);
  // a league's card for tonight, also after midnight (the night is still the 28th on the 29th)
  assert.equal(readsEvery30s({status: 2, cards: [{kind: "league", league: league(), night: TODAY}]}, TODAY, TODAY), true);
  assert.equal(readsEvery30s({status: 2, cards: [{kind: "league", league: league(), night: "2026-11-28"}]}, "2026-11-29", "2026-11-28"), true);
  // a tournament's card on its day
  assert.equal(readsEvery30s({status: 2, cards: [{kind: "tournament", tournament: tournament({date: TODAY})}]}, TODAY, TODAY), true);
  // cards for other days, and no cards at all
  assert.equal(readsEvery30s({status: 2, cards: [{kind: "league", league: league(), night: "2026-12-02"}, {kind: "tournament", tournament: tournament()}]}, TODAY, TODAY), false);
  assert.equal(readsEvery30s({status: 1, cards: []}, TODAY, TODAY), false);
});

test("Sljedeća natjecanja says it has nothing only once the leagues and every listed league's nights are read; nights that didn't load count as none", () => {
  // the league list not in yet
  assert.equal(nextListSettled(false, [], {}), false);
  // a league's nights still coming
  assert.equal(nextListSettled(true, [4, 9], {4: []}), false);
  // every league's nights in, one of them failed (read as [])
  assert.equal(nextListSettled(true, [4, 9], {4: [{}], 9: []}), true);
  // no other league at all
  assert.equal(nextListSettled(true, [], {}), true);
});
