import assert from "node:assert/strict";
import {test} from "node:test";
import {leagueClock, leagueMoment} from "@/app/_lib/dates";
import {admittedFromWaiting, arrivalPhase, arrivalWindow, beforeTournamentDay, DayEntry, hasRoom, isTournamentDay, koloBeforeDayNote, koloTeams, noShowStep, noShowTimes, startSwitch, tournamentTimesErrors} from "@/app/_lib/tournamentDay";
import {addToDay, banActive, banDay, banDaysLeft, banUntil, leagueBanLine, untilLabel} from "@/app/_lib/bans";
import {tableState, StateTable} from "@/app/_lib/tableState";

// A tournament's day: the arrival window and the start time's switch, who a Kolo pairs, the no-show clock, the bans
// and the admin's table statuses

test("a tournament has both Okupljanje and Početak, the gathering before the start", () => {
  assert.deepEqual(tournamentTimesErrors("17:30", "18:00"), {});
  assert.deepEqual(tournamentTimesErrors("00:00", "23:59"), {});
  assert.deepEqual(tournamentTimesErrors(null, null), {gathering: "Upiši vrijeme okupljanja.", start: "Upiši vrijeme početka."});
  // the form's empty fields
  assert.deepEqual(tournamentTimesErrors("", " "), {gathering: "Upiši vrijeme okupljanja.", start: "Upiši vrijeme početka."});
  assert.deepEqual(tournamentTimesErrors("17:30", null), {start: "Upiši vrijeme početka."});
  assert.deepEqual(tournamentTimesErrors(undefined, "18:00"), {gathering: "Upiši vrijeme okupljanja."});
  assert.deepEqual(tournamentTimesErrors("18:00", "18:00"), {gathering: "Okupljanje mora biti prije početka."});
  assert.deepEqual(tournamentTimesErrors("19:00", "18:00"), {gathering: "Okupljanje mora biti prije početka."});
  assert.deepEqual(tournamentTimesErrors("7:30", "18:00"), {gathering: "Vrijeme mora biti od 00:00 do 23:59."});
});

test("league time: a wall clock in Zagreb in winter and in summer", () => {
  assert.equal(leagueMoment("2026-10-31", "10:00").toISOString(), "2026-10-31T09:00:00.000Z");
  assert.equal(leagueMoment("2026-07-19", "09:30").toISOString(), "2026-07-19T07:30:00.000Z");
  // the night the clocks go back (25. 10. 2026): 01:30 is still summer time
  assert.equal(leagueMoment("2026-10-25", "01:30").toISOString(), "2026-10-24T23:30:00.000Z");
  assert.equal(leagueClock(new Date("2026-10-31T08:43:00Z")), "9:43");
});

test("a tournament played past midnight keeps its day until 08:00 the next morning (DECISIONS #104)", () => {
  const saturday = new Date("2026-11-21T00:00:00.000Z");
  // 23:30, 02:00 and 07:59 in Zagreb (winter time, UTC+1)
  assert.equal(isTournamentDay(saturday, new Date("2026-11-21T22:30:00Z")), true);
  assert.equal(isTournamentDay(saturday, new Date("2026-11-22T01:00:00Z")), true);
  assert.equal(isTournamentDay(saturday, new Date("2026-11-22T06:59:00Z")), true);
  // 08:00: Sunday only
  assert.equal(isTournamentDay(saturday, new Date("2026-11-22T07:00:00Z")), false);
  assert.equal(isTournamentDay(new Date("2026-11-22T00:00:00.000Z"), new Date("2026-11-22T07:00:00Z")), true);
});

test("before the tournament's day a Kolo is only a sketch: the day starts at midnight of its date, and a past date is never before (DECISIONS 175)", () => {
  const sunday = new Date("2026-11-22T00:00:00.000Z");
  // Saturday 07:59, 12:00 and 23:59 in Zagreb (winter time, UTC+1): not yet
  assert.equal(beforeTournamentDay(sunday, new Date("2026-11-21T06:59:00Z")), true);
  assert.equal(beforeTournamentDay(sunday, new Date("2026-11-21T11:00:00Z")), true);
  assert.equal(beforeTournamentDay(sunday, new Date("2026-11-21T22:59:00Z")), true);
  // Sunday from midnight, its night until Monday 08:00, and after it: the day has come
  assert.equal(beforeTournamentDay(sunday, new Date("2026-11-21T23:00:00Z")), false);
  assert.equal(beforeTournamentDay(sunday, new Date("2026-11-22T17:00:00Z")), false);
  assert.equal(beforeTournamentDay(sunday, new Date("2026-11-23T06:59:00Z")), false);
  assert.equal(beforeTournamentDay(sunday, new Date("2026-11-30T12:00:00Z")), false);
  // a week ahead
  assert.equal(beforeTournamentDay(new Date("2026-11-29T00:00:00.000Z"), new Date("2026-11-22T17:00:00Z")), true);
  // the organizer's note on the sketch says the day
  assert.equal(koloBeforeDayNote("2026-11-22"), "Samo skica, od svih prijavljenih ekipa. Kolo se objavljuje na dan turnira (ned 22. 11.): tada ga složi ponovo, od ekipa koje potvrde dolazak.");
});

test("Tu smo opens at Okupljanje and closes at Početak; without Okupljanje half an hour before", () => {
  const w = arrivalWindow({date: "2026-10-31", gathering_time: "09:30", start_time: "10:00"})!;
  assert.equal(w.opens.toISOString(), "2026-10-31T08:30:00.000Z");
  assert.equal(w.closes.toISOString(), "2026-10-31T09:00:00.000Z");
  assert.equal(arrivalPhase(w, new Date("2026-10-31T08:00:00Z")), "before");
  assert.equal(arrivalPhase(w, new Date("2026-10-31T08:45:00Z")), "open");
  assert.equal(arrivalPhase(w, new Date("2026-10-31T09:00:00Z")), "closed");
  // the switch ran early (Kolo 1 published): closed
  assert.equal(arrivalPhase(w, new Date("2026-10-31T08:45:00Z"), new Date()), "closed");
  const noGathering = arrivalWindow({date: "2026-10-31", gathering_time: null, start_time: "10:00"})!;
  assert.equal(noGathering.opens.toISOString(), "2026-10-31T08:30:00.000Z");
  assert.equal(arrivalWindow({date: "2026-10-31", gathering_time: "09:30", start_time: null}), null);
  assert.equal(arrivalPhase(null, new Date()), "none");
});

const entry = (teamId: number, status: "REGISTERED" | "WAITING", minute: number, arrived: boolean, extra: Partial<DayEntry> = {}): DayEntry => ({
  teamId,
  status,
  registeredAt: new Date(Date.UTC(2026, 9, 20, 12, minute)),
  arrived,
  active: true,
  excluded: false,
  ...extra,
});

test("at the start: unconfirmed teams become inactive, confirmed waiting teams come in up to the limit", () => {
  const entries = [
    entry(1, "REGISTERED", 1, true),
    entry(2, "REGISTERED", 2, false),
    entry(3, "REGISTERED", 3, true),
    entry(4, "REGISTERED", 4, false),
    entry(10, "WAITING", 5, false),
    entry(11, "WAITING", 6, true),
    entry(12, "WAITING", 7, true),
  ];
  // limit 4: two confirmed, two places free, but only 11 and 12 confirmed on the list
  assert.deepEqual(startSwitch(entries, 4), {inactive: [2, 4], admitted: [11, 12]});
  // limit 3: one place
  assert.deepEqual(startSwitch(entries, 3), {inactive: [2, 4], admitted: [11]});
  // no limit: nobody waits, the unconfirmed still become inactive
  assert.deepEqual(startSwitch(entries.slice(0, 4), null), {inactive: [2, 4], admitted: []});
});

test("a Kolo pairs only teams that confirmed arrival, also a Kolo 1 made before Početak", () => {
  const entries = [
    entry(1, "REGISTERED", 1, true),
    entry(2, "REGISTERED", 2, false),
    entry(3, "REGISTERED", 3, true),
    entry(4, "REGISTERED", 4, true, {active: false}),
    entry(5, "REGISTERED", 5, true, {excluded: true}),
    entry(10, "WAITING", 6, false),
    entry(11, "WAITING", 7, true),
    entry(12, "WAITING", 8, true),
  ];
  // before the switch: 2 hasn't confirmed, so it isn't paired and its place (limit 3) goes to the first confirmed
  // waiting team; 10 hasn't confirmed either
  assert.deepEqual(koloTeams(entries, 3, {confirmation: true, switched: false}), [1, 3, 11]);
  assert.deepEqual(koloTeams(entries, null, {confirmation: true, switched: false}), [1, 3, 11, 12]);
  // after the switch: in, active, not excluded and confirmed; a team still active without a confirmation (Makni
  // potvrdu after the start) isn't paired either
  assert.deepEqual(koloTeams(entries, 4, {confirmation: true, switched: true}), [1, 3]);
  // a tournament without a start time has no Potvrda dolaska: its playing teams as they are
  assert.deepEqual(koloTeams(entries, 4, {confirmation: false, switched: false}), [1, 2, 3]);
});

test("before the tournament's day nobody can confirm, so Kolo 1's sketch has every team signed up and active, confirmed or not, and none of the waiting list (DECISIONS 175)", () => {
  const entries = [
    entry(1, "REGISTERED", 1, true),
    entry(2, "REGISTERED", 2, false),
    entry(3, "REGISTERED", 3, false),
    entry(4, "REGISTERED", 4, false, {active: false}),
    entry(5, "REGISTERED", 5, false, {excluded: true}),
    entry(10, "WAITING", 6, true),
  ];
  assert.deepEqual(koloTeams(entries, 3, {confirmation: true, switched: false, before: true}), [1, 2, 3]);
  // on its day the same teams give only the confirmed one, and the confirmed waiting team takes a free place
  assert.deepEqual(koloTeams(entries, 3, {confirmation: true, switched: false}), [1, 10]);
});

test("during the tournament a place freed lets the first confirmed waiting team in", () => {
  const entries = [entry(1, "REGISTERED", 1, true), entry(2, "REGISTERED", 2, true, {active: false}), entry(10, "WAITING", 5, false), entry(11, "WAITING", 6, true)];
  assert.deepEqual(admittedFromWaiting(entries, 2), [11]);
  assert.equal(hasRoom(entries, 2), true);
  assert.equal(hasRoom([...entries.slice(0, 1), entry(3, "REGISTERED", 3, true)], 2), false);
  // an excluded team takes no place
  assert.equal(hasRoom([entry(1, "REGISTERED", 1, true), entry(3, "REGISTERED", 3, true, {excluded: true})], 2), true);
});

test("Nedolazak za stol: the question at 4, Ne, nisu došli from 6, the skip at 10 minutes", () => {
  const out = new Date("2026-10-31T10:00:00Z");
  const times = noShowTimes(out);
  assert.equal(times.ask.toISOString(), "2026-10-31T10:04:00.000Z");
  assert.equal(times.unlock.toISOString(), "2026-10-31T10:06:00.000Z");
  assert.equal(times.skip.toISOString(), "2026-10-31T10:10:00.000Z");
  const at = (m: number, s = 0) => new Date(out.getTime() + m * 60_000 + s * 1000);
  assert.equal(noShowStep(out, at(3, 59)), "waiting");
  assert.equal(noShowStep(out, at(4)), "asking");
  assert.equal(noShowStep(out, at(5, 59)), "asking");
  assert.equal(noShowStep(out, at(6)), "answerable");
  assert.equal(noShowStep(out, at(9, 59)), "answerable");
  assert.equal(noShowStep(out, at(10)), "due");
});

test("a ban's length: weeks, months to the last day of a short month, years, Trajno", () => {
  assert.equal(addToDay("2026-10-29", 10, "days"), "2026-11-08");
  assert.equal(banUntil("2026-10-29", "week"), "2026-11-05");
  assert.equal(banUntil("2026-10-29", "month"), "2026-11-29");
  assert.equal(banUntil("2026-01-31", "month"), "2026-02-28");
  assert.equal(banUntil("2026-10-29", "3months"), "2027-01-29");
  assert.equal(banUntil("2026-10-29", "year"), "2027-10-29");
  assert.equal(banUntil("2026-10-29", "forever"), null);
  assert.equal(banUntil("2026-10-29", "custom", {n: 2, unit: "weeks"}), "2026-11-12");
  assert.equal(untilLabel("2026-11-08"), "Do 8. 11. 2026");
  assert.equal(untilLabel(null), "Bez isteka · dok admin ne ukine");
  assert.equal(banDay("2026-11-08"), "8. 11. 2026");
  assert.equal(banDaysLeft("2026-11-08", "2026-10-29"), 10);
});

test("a ban holds until its day, unless lifted", () => {
  assert.equal(banActive({until: "2026-11-08", lifted: false}, "2026-11-07"), true);
  assert.equal(banActive({until: "2026-11-08", lifted: false}, "2026-11-08"), false);
  assert.equal(banActive({until: null, lifted: false}, "2030-01-01"), true);
  assert.equal(banActive({until: null, lifted: true}, "2026-11-01"), false);
});

const base: StateTable = {
  status: "PUBLISHED",
  open: true,
  bye: false,
  published_at: new Date("2026-10-31T10:00:00Z"),
  started: false,
  attendance: null,
  attendance_at: null,
  answered_by: null,
  other: null,
  matches: [],
  team1: "Istrani",
  team2: "Imoćani",
  matches_per_round: 2,
  today: true,
};
const clock = (d: Date) => leagueClock(d);

test("the admin's table statuses", () => {
  const at = (m: number, s = 0) => new Date(Date.parse("2026-10-31T10:00:00Z") + m * 60_000 + s * 1000);
  assert.equal(tableState(base, at(3), 35, clock).label, "Novo");
  const asking = tableState(base, at(6, 8), 35, clock);
  assert.equal(asking.kind, "asking");
  assert.equal(asking.label, "Upit · 3:52");
  assert.equal(asking.note, "Igra nije počela. U 11:10 obje ekipe ispadaju iz turnira.");
  assert.equal(tableState({...base, started: true}, at(20), 35, clock).label, "Uživo");
  const noShow = tableState({...base, open: false, attendance: "NO_SHOW", attendance_at: at(8), answered_by: "Dalmatinci", other: "Purgeri"}, at(9), 35, clock);
  assert.equal(noShow.label, "Nedolazak");
  assert.equal(noShow.note, "Dalmatinci prijavili u 11:08 · 5 : 0 po partiji · Purgeri isključeni");
  assert.equal(tableState({...base, open: false, attendance: "SKIPPED", attendance_at: at(10)}, at(11), 35, clock).label, "Preskočen");
  // Uredi ishod: the admin's result says so
  const given = tableState({...base, open: false, attendance: "NO_SHOW", attendance_by_admin: true, attendance_at: at(30), answered_by: "Dalmatinci", other: "Purgeri"}, at(31), 35, clock);
  assert.deepEqual([given.kind, given.label, given.note], ["no_show", "Dodijeljena pobjeda", "Odluka admina: pobjeđuju Dalmatinci · 5 : 0 po partiji · Purgeri isključeni"]);
  assert.equal(tableState({...base, open: false, attendance: "SKIPPED", attendance_by_admin: true, attendance_at: at(30)}, at(31), 35, clock).note, "Odluka admina: meč se ne boduje, obje ekipe su isključene.");
  const expired = tableState(
    {...base, started: true, matches: [{score1: 1010, score2: 700, time_expired: false}, {score1: 640, score2: 588, time_expired: true}], open: false},
    at(80),
    35,
    clock
  );
  assert.equal(expired.label, "Vrijeme isteklo");
  assert.equal(expired.note, "Partija 2 završena nakon 35 min s upisanim rezultatom. Pobjeđuju Istrani.");
  assert.equal(tableState({...base, open: false, started: true, matches: [{score1: 1001, score2: 700, time_expired: false}]}, at(80), 35, clock).label, "Gotovo");
  // a table of another day never asks
  assert.equal(tableState({...base, today: false}, at(9), 35, clock).label, "Novo");
});

// The Zabrana box on Početna's league card is two sentences: whose ban and until when, then who to ask (canvas Plave
// kartice L14, DECISIONS 136: "Do tada ekipa ne igra u ligi" went, the box's title says it)
test("a banned league team reads whose ban it is, until when, and to ask the organizer", () => {
  assert.equal(leagueBanLine({until: "2026-11-08", player: null, me: true}), "Imaš zabranu do 8. 11. 2026. Za pitanja se javite organizatoru.");
  assert.equal(leagueBanLine({until: null, player: "Marko Horvat", me: false}), "Marko Horvat ima zabranu. Za pitanja se javite organizatoru.");
  assert.equal(leagueBanLine({until: "2026-11-08", player: null, me: false}), "Ekipa ima zabranu do 8. 11. 2026. Za pitanja se javite organizatoru.");
});
