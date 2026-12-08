import assert from "node:assert/strict";
import {test} from "node:test";
import {
  blueTitle,
  endCard,
  eveningOver,
  isTableShape,
  lastTournamentTable,
  leagueCanLeave,
  leagueCardState,
  leagueLeaveSheet,
  leaguePlaceRow,
  leaveUnder,
  nextKoloOf,
  tournamentCanLeave,
  tournamentCardState,
  tournamentPlaceRow,
  type LeagueCardInput,
  type TournamentCardInput,
} from "@/app/_lib/ui/blueCard";

// Početna's blue card on the phone (Claude Design 01 A · sve plave kartice, DECISIONS 117): one card for a league and
// a tournament, the state picked from the team's day

type Arrival = NonNullable<LeagueCardInput["arrival"]>;
const arrival = (over: Partial<Arrival> = {}): Arrival => ({phase: "open", here: false, left: false, lastRound: false, banned: false, askAdmin: false, ...over});
const evening = (over: Partial<NonNullable<LeagueCardInput["evening"]>> = {}) => ({kola: 0, lastTable: null, lastKoloOut: false, ...over});
const league = (over: Partial<LeagueCardInput> = {}): LeagueCardInput => ({tonight: true, openTable: false, arrival: arrival(), evening: evening(), ...over});
const played = (k: number, n: number, bye = false) => ({kolo: [k, n] as [number, number], bye});

test("only the name and the title differ: Sljedeća večer / Sljedeći turnir before the day, Večeras / Turnir danas on it", () => {
  assert.equal(blueTitle("league", false), "Sljedeća večer");
  assert.equal(blueTitle("league", true), "Večeras");
  assert.equal(blueTitle("tournament", false), "Sljedeći turnir");
  assert.equal(blueTitle("tournament", true), "Turnir danas");
});

test("before the day both cards invite (Pozovi ekipu), whatever else is known (Liga 1–3, Turnir 2–3)", () => {
  assert.equal(leagueCardState(league({tonight: false, arrival: null, evening: null})), "invite");
  // a tournament with a start time has its window's phase "before" on every day before its own (the API's day): the old
  // card showed Potvrda dolaska with a disabled Tu smo there
  for (const waiting of [false, true]) {
    for (const dayPhase of ["none", "before", "open", "closed"] as const) {
      assert.equal(tournamentCardState(tournament({beforeDay: true, dayPhase, me: me({waiting})})), "invite", `${waiting ? "waiting" : "in"}, ${dayPhase}`);
      assert.equal(tournamentCardState(tournament({beforeDay: true, dayPhase, me: me({waiting, arrival: true})})), "invite", `${waiting ? "waiting" : "in"}, ${dayPhase}, arrived`);
    }
  }
});

test("the league's Potvrda dolaska: the button waits before the window, then Tu smo, then Krećemo uskoro (Liga 4, 5, 9c)", () => {
  assert.equal(leagueCardState(league({arrival: arrival({phase: "before"})})), "arrivalSoon");
  assert.equal(leagueCardState(league({arrival: arrival({phase: "open"})})), "arrivalOpen");
  // here before the first Kolo, before the start or after it
  assert.equal(leagueCardState(league({arrival: arrival({phase: "open", here: true})})), "starting");
  assert.equal(leagueCardState(league({arrival: arrival({phase: "started", here: true})})), "starting");
});

test("the league after the start without the team: Niste potvrdili, Otišli ste, and once the last Kolo is out no way in (Liga 8, 9, 10)", () => {
  assert.equal(leagueCardState(league({arrival: arrival({phase: "started"}), evening: evening({kola: 1})})), "missed");
  assert.equal(leagueCardState(league({arrival: arrival({phase: "started", left: true}), evening: evening({kola: 1, lastTable: played(1, 1)})})), "left");
  assert.equal(leagueCardState(league({arrival: arrival({phase: "started", lastRound: true}), evening: evening({kola: 3})})), "tooLate");
  assert.equal(leagueCardState(league({arrival: arrival({phase: "started", left: true, lastRound: true}), evening: evening({kola: 3, lastTable: played(1, 3)})})), "tooLate");
});

test("before the start, a team that left once a Kolo was out early is Otišli ste; with no Kolo out it is asked again; a team that never came is still asked when a Kolo is out early (DECISIONS 119.8)", () => {
  assert.equal(leagueCardState(league({arrival: arrival({phase: "open", left: true}), evening: evening({kola: 1, lastTable: played(1, 1)})})), "left");
  assert.equal(leagueCardState(league({arrival: arrival({phase: "open", left: true}), evening: evening({kola: 0})})), "arrivalOpen");
  assert.equal(leagueCardState(league({arrival: arrival({phase: "open"}), evening: evening({kola: 1})})), "arrivalOpen");
});

test("a two-place night that hasn't placed the team asks it to call the admin, in every phase (Liga 11); a ban comes first", () => {
  for (const phase of ["before", "open", "started"] as const) assert.equal(leagueCardState(league({arrival: arrival({phase, askAdmin: true})})), "askAdmin");
  assert.equal(leagueCardState(league({arrival: arrival({askAdmin: true, banned: true})})), "ban");
});

test("the league's tables: Započni igru first, then Sljedeći stol, Ovo kolo pauzirate and Uskačete sljedeće kolo (Liga 12–15b)", () => {
  const here = arrival({phase: "started", here: true});
  assert.equal(leagueCardState(league({openTable: true, arrival: here, evening: evening({kola: 3, lastTable: played(3, 3), lastKoloOut: true})})), "table");
  assert.equal(leagueCardState(league({arrival: here, evening: evening({kola: 1, lastTable: played(1, 1)})})), "next");
  assert.equal(leagueCardState(league({arrival: here, evening: evening({kola: 2, lastTable: played(2, 2, true)})})), "bye");
  // confirmed after the night's first Kolo: the next one
  assert.equal(leagueCardState(league({arrival: here, evening: evening({kola: 1})})), "joining");
  // a Kolo published before the night's start time counts as started for a team that played it
  assert.equal(leagueCardState(league({arrival: arrival({phase: "open", here: true}), evening: evening({kola: 1, lastTable: played(1, 1)})})), "next");
});

test("Kraj večeri once the team's table of the place's last Kolo is closed, also after leaving; a fourth Kolo made later isn't the last", () => {
  assert.equal(leagueCardState(league({arrival: arrival({phase: "started", here: true}), evening: evening({kola: 3, lastTable: played(3, 3), lastKoloOut: true})})), "end");
  assert.equal(leagueCardState(league({arrival: arrival({phase: "started", left: true, lastRound: true}), evening: evening({kola: 3, lastTable: played(3, 3, true), lastKoloOut: true})})), "end");
  assert.equal(leagueCardState(league({arrival: arrival({phase: "started", here: true}), evening: evening({kola: 4, lastTable: played(3, 4), lastKoloOut: true})})), "next");
});

test("a league night without a start time has no Potvrda dolaska: the plain card until the team's first table", () => {
  assert.equal(leagueCardState(league({arrival: null, evening: evening()})), "plain");
  assert.equal(leagueCardState(league({arrival: null, evening: evening({kola: 1, lastTable: played(1, 1)})})), "next");
  // the window's end (08:00) is no arrival any more
  assert.equal(leagueCardState(league({arrival: arrival({phase: "over"}), evening: evening()})), "plain");
});

type Me = TournamentCardInput["me"];
const me = (over: Partial<Me> = {}): Me => ({waiting: false, arrival: false, active: true, excluded: false, playsFrom: null, ...over});
const tournament = (over: Partial<TournamentCardInput> = {}): TournamentCardInput => ({beforeDay: false, openTable: false, me: me(), dayPhase: "open", started: false, lastKoloMade: false, last: null, ...over});

test("the tournament's day as the league's night: the waiting button, Tu smo, then Krećemo uskoro (Turnir 4, 9c)", () => {
  assert.equal(tournamentCardState(tournament({dayPhase: "before"})), "arrivalSoon");
  assert.equal(tournamentCardState(tournament({dayPhase: "open"})), "arrivalOpen");
  assert.equal(tournamentCardState(tournament({dayPhase: "open", me: me({arrival: true})})), "starting");
  // the start time came, Kolo 1 isn't out yet
  assert.equal(tournamentCardState(tournament({dayPhase: "closed", me: me({arrival: true})})), "starting");
  // the waiting list's confirmed team waits for a place (Turnir 11), before and after the start
  assert.equal(tournamentCardState(tournament({dayPhase: "open", me: me({waiting: true, arrival: true})})), "waiting");
  assert.equal(tournamentCardState(tournament({dayPhase: "closed", started: true, me: me({waiting: true, arrival: true})})), "waiting");
});

test("the tournament without the team: Niste potvrdili dolazak, Ekipa ne igra, and no way in once the last Kolo is made (Turnir 6, 10)", () => {
  assert.equal(tournamentCardState(tournament({dayPhase: "closed", me: me({active: false})})), "missed");
  assert.equal(tournamentCardState(tournament({dayPhase: "closed", started: true, me: me({active: false, arrival: true})})), "left");
  assert.equal(tournamentCardState(tournament({dayPhase: "closed", started: true, lastKoloMade: true, me: me({active: false})})), "tooLate");
  // a waiting team that hasn't confirmed can still say it came
  assert.equal(tournamentCardState(tournament({dayPhase: "closed", started: true, me: me({waiting: true})})), "missed");
  assert.equal(tournamentCardState(tournament({dayPhase: "closed", started: true, lastKoloMade: true, me: me({waiting: true})})), "tooLate");
});

test("the tournament's tables as the league's: Započni igru, Sljedeći stol, Ovo kolo pauzirate, Uskačete sljedeće kolo (Turnir 7–9, 13)", () => {
  const on = {dayPhase: "closed" as const, started: true, me: me({arrival: true})};
  assert.equal(tournamentCardState(tournament({...on, openTable: true, last: {kolo: 1, bye: false, final: false}})), "table");
  assert.equal(tournamentCardState(tournament({...on, last: {kolo: 1, bye: false, final: false}})), "next");
  assert.equal(tournamentCardState(tournament({...on, last: {kolo: 2, bye: true, final: false}})), "bye");
  // joined after the start: until its first table of the Kolo it plays from
  assert.equal(tournamentCardState(tournament({...on, me: me({arrival: true, playsFrom: 3}), last: {kolo: 1, bye: false, final: false}})), "joining");
  assert.equal(tournamentCardState(tournament({...on, me: me({arrival: true, playsFrom: 3}), last: {kolo: 3, bye: false, final: false}})), "next");
  // its table of the last Kolo played while others still play
  assert.equal(tournamentCardState(tournament({...on, last: {kolo: 5, bye: false, final: true}})), "done");
  // started, the team's first table not out yet
  assert.equal(tournamentCardState(tournament({...on})), "starting");
});

test("an excluded team sees Isključeni before anything else (Turnir 12); a tournament without Potvrda dolaska has the plain card", () => {
  assert.equal(tournamentCardState(tournament({dayPhase: "closed", started: true, openTable: true, me: me({excluded: true})})), "excluded");
  assert.equal(tournamentCardState(tournament({dayPhase: "none"})), "plain");
  assert.equal(tournamentCardState(tournament({dayPhase: "none", started: true})), "plain");
});

// Kraj turnira ("done") is drawn as the night's card, like Kraj večeri, since the canvas Plave kartice (DECISIONS 136)
test("the table's shape and Odlazimo under it: at a table after this Kolo, between tables Odlazimo, none for a team that can't leave", () => {
  for (const s of ["starting", "table", "next", "bye", "joining", "waiting", "excluded"] as const) assert.ok(isTableShape(s), s);
  for (const s of ["invite", "plain", "arrivalSoon", "arrivalOpen", "missed", "left", "tooLate", "askAdmin", "ban", "end", "done"] as const) assert.ok(!isTableShape(s), s);
  assert.equal(leaveUnder("table", true), "atTable");
  assert.equal(leaveUnder("starting", true), "between");
  assert.equal(leaveUnder("waiting", true), "between");
  assert.equal(leaveUnder("next", false), null);
  assert.equal(leaveUnder("excluded", true), null);
  assert.equal(leaveUnder("done", true), null);
  assert.equal(leaveUnder("arrivalOpen", true), null);
});

test("a league team's Odlazimo before the start only takes Tu smo back; once a Kolo is out, or after the start, it leaves; at a table it is after this Kolo (DECISIONS 119.8)", () => {
  assert.equal(leagueLeaveSheet("between", "open", 0), "beforeStart");
  assert.equal(leagueLeaveSheet("between", "open", 1), "between");
  assert.equal(leagueLeaveSheet("between", "started", 0), "between");
  assert.equal(leagueLeaveSheet("atTable", "open", 1), "atTable");
});

test("the team's latest table among a tournament's published Kolos, its side, score and a bye; a draft doesn't count", () => {
  const BYE = 0;
  const table = (id: number, a: number, b: number, wins: [number, number]) => ({id, table_number: id, team1_id: a, team2_id: b, team1_wins: wins[0], team2_wins: wins[1]});
  const kolos = [
    {number: 1, published: true, tables: [table(1, 7, 8, [2, 0]), table(2, 9, 10, [1, 1])]},
    {number: 2, published: true, tables: [table(3, 8, 9, [0, 0]), table(4, 10, 7, [1, 0])]},
    {number: 3, published: false, tables: [table(5, 7, 9, [0, 0])]},
  ];
  const last = lastTournamentTable(kolos, 7, (id) => id === BYE)!;
  assert.deepEqual([last.kolo, last.table, last.opponentSide, last.score, last.bye], [2, 4, 1, [0, 1], false]);
  assert.equal(lastTournamentTable(kolos, 11, (id) => id === BYE), null);
  const bye = lastTournamentTable([{number: 1, published: true, tables: [table(6, 7, BYE, [2, 0])]}], 7, (id) => id === BYE)!;
  assert.deepEqual([bye.kolo, bye.bye, bye.score], [1, true, [2, 0]]);
  assert.equal(lastTournamentTable(kolos, null, () => false), null);
});

test("a team waiting for a place comes into the Kolo after the published ones, the last at most", () => {
  assert.equal(nextKoloOf(0, 5), 1);
  assert.equal(nextKoloOf(2, 5), 3);
  assert.equal(nextKoloOf(5, 5), 5);
});

const kartas = {name: "Kartaš", url: "https://maps.app.goo.gl/kartas"};
const lanterna = {name: "Lanterna", url: null};

test("Lokacija: the time and the place, Okupljanje od under it (no address) and the map, the team's own place on a two-place night", () => {
  const row = (over: Partial<Parameters<typeof leaguePlaceRow>[0]>) =>
    leaguePlaceRow({time: "19:30", gathering: "19:00", first: kartas, second: null, slot: undefined, tonight: false, state: "invite", ...over});
  assert.deepEqual(row({}), {title: "19:30 · Kartaš", sub: "Okupljanje od 19:00", map: kartas.url});
  assert.deepEqual(row({gathering: null}), {title: "19:30 · Kartaš", sub: null, map: kartas.url});
  // a link that isn't a safe one isn't offered
  assert.equal(row({first: {name: "Kartaš", url: "javascript:alert(1)"}})?.map, null);
  // two places: Podjela put the team at the second, which has no link
  assert.deepEqual(row({second: lanterna, slot: 2}), {title: "19:30 · Lanterna", sub: "Okupljanje od 19:00", map: null});
  assert.deepEqual(row({second: lanterna, slot: 1}), {title: "19:30 · Kartaš", sub: "Okupljanje od 19:00", map: kartas.url});
});

test("a two-place night that hasn't placed the team: Lokacija nije potvrđena before the day, Lokacija nepoznata on it, no map (Liga 2, 11)", () => {
  const row = (tonight: boolean) => leaguePlaceRow({time: "19:30", gathering: "19:00", first: kartas, second: lanterna, slot: undefined, tonight, state: tonight ? "askAdmin" : "invite"});
  assert.deepEqual(row(false), {title: "19:30 · Lokacija nije potvrđena", sub: "Okupljanje od 19:00", map: null});
  assert.deepEqual(row(true), {title: "19:30 · Lokacija nepoznata", sub: "Okupljanje od 19:00", map: null});
});

test("no Lokacija at Kraj večeri or for a night without a place; a tournament's row from its own place", () => {
  assert.equal(leaguePlaceRow({time: "19:30", gathering: null, first: kartas, second: null, slot: undefined, tonight: true, state: "end"}), null);
  assert.equal(leaguePlaceRow({time: "19:30", gathering: null, first: null, second: null, slot: undefined, tonight: false, state: "invite"}), null);
  assert.deepEqual(tournamentPlaceRow({start_time: "10:00", gathering_time: "9:00", location: {name: "Klub Trešnjevka", url: null}}), {title: "10:00 · Klub Trešnjevka", sub: "Okupljanje od 9:00", map: null});
  assert.equal(tournamentPlaceRow({start_time: "10:00", gathering_time: "9:00", location: {name: null, url: null}}), null);
});

test("who has Odlazimo: a league's team that is here; a tournament's team that plays (before the start once it confirmed) or waits confirmed", () => {
  assert.equal(leagueCanLeave(null), false);
  assert.equal(leagueCanLeave({phase: "started", here: true, banned: false}), true);
  assert.equal(leagueCanLeave({phase: "open", here: true, banned: false}), true);
  assert.equal(leagueCanLeave({phase: "started", here: false, banned: false}), false);
  assert.equal(leagueCanLeave({phase: "over", here: true, banned: false}), false);
  assert.equal(leagueCanLeave({phase: "started", here: true, banned: true}), false);

  // before the start: only with a confirmation to take back
  assert.equal(tournamentCanLeave(me({arrival: true}), false), true);
  assert.equal(tournamentCanLeave(me(), false), false);
  // after it: a team that plays, also one without a confirmation (a tournament without Potvrda dolaska)
  assert.equal(tournamentCanLeave(me(), true), true);
  assert.equal(tournamentCanLeave(me({active: false, arrival: true}), true), false);
  // the waiting list: only a team that confirmed
  assert.equal(tournamentCanLeave(me({waiting: true}), true), false);
  assert.equal(tournamentCanLeave(me({waiting: true, arrival: true}), true), true);
  assert.equal(tournamentCanLeave(me({waiting: true, arrival: true}), false), true);
  assert.equal(tournamentCanLeave(me({excluded: true, arrival: true}), true), false);
});

test("a league team's evening is over once its table of the place's last Kolo is closed, and not before", () => {
  const table = (k: number, of: number) => ({kolo: [k, of] as [number, number]});
  assert.equal(eveningOver({lastTable: table(5, 5), lastKoloOut: true}), true);
  // the last Kolo is out, but the team's latest closed table is the one before it
  assert.equal(eveningOver({lastTable: table(4, 5), lastKoloOut: true}), false);
  // every published Kolo played, but the place has more to come
  assert.equal(eveningOver({lastTable: table(3, 3), lastKoloOut: false}), false);
  assert.equal(eveningOver({lastTable: null, lastKoloOut: true}), false);
});

test("Kraj večeri and Kraj turnira show the team's wins, draws, losses and points difference, and the player's rating change", () => {
  const end = endCard({wins: 3, draws: 1, losses: 1, point_difference: 486}, 14, 5);
  assert.equal(end.title, "Odigrano svih 5 kola");
  assert.deepEqual(end.tiles, [
    {label: "Pobjede", value: "3"},
    {label: "Neriješeno", value: "1"},
    {label: "Porazi", value: "1"},
    {label: "Razlika", value: "+486"},
  ]);
  assert.deepEqual(end.rating, {text: "+14", tone: "up"});
  // a negative difference and change with a real minus sign, a zero without one
  const down = endCard({wins: 0, draws: 1, losses: 2, point_difference: -312}, -9, 3);
  assert.equal(down.tiles![3].value, "−312");
  assert.deepEqual(down.rating, {text: "−9", tone: "down"});
  assert.deepEqual(endCard({wins: 1, draws: 0, losses: 1, point_difference: 0}, 0, 2).rating, {text: "0", tone: "flat"});
});

test("the end card's title counts the Kola in Croatian, and without the standings or the day's rating it leaves those out", () => {
  assert.equal(endCard(null, null, 1).title, "Odigrano jedino kolo");
  assert.equal(endCard(null, null, 3).title, "Odigrana sva 3 kola");
  assert.equal(endCard(null, null, 7).title, "Odigrano svih 7 kola");
  assert.equal(endCard(null, null, 3).tiles, null);
  assert.equal(endCard(null, undefined, 3).rating, null);
});
