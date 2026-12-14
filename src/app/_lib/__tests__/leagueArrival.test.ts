import assert from "node:assert/strict";
import {test} from "node:test";
import {arrivalEffect, asksAdmin, isHere, lastRoundOut, leagueArrivalPhase, leagueArrivalWindow, nightPlayedOut, novoKoloClosed, novoKoloNight, placeKolos, tonightOver} from "@/app/_lib/leagueArrival";
import {nightMedalsUp} from "@/app/_lib/ui/standings";

// Potvrda dolaska in the league: the window and what each button does

test("Tu smo opens half an hour before the night's start and holds until 08:00 the next morning (DECISIONS #104)", () => {
  const w = leagueArrivalWindow("2026-11-04", "20:00")!;
  assert.equal(w.opens.toISOString(), "2026-11-04T18:30:00.000Z");
  assert.equal(w.start.toISOString(), "2026-11-04T19:00:00.000Z");
  assert.equal(w.closes.toISOString(), "2026-11-05T07:00:00.000Z");
  assert.equal(leagueArrivalPhase(w, new Date("2026-11-04T18:00:00Z")), "before");
  assert.equal(leagueArrivalPhase(w, new Date("2026-11-04T18:30:00Z")), "open");
  assert.equal(leagueArrivalPhase(w, new Date("2026-11-04T19:00:00Z")), "started");
  // past midnight the night is still on
  assert.equal(leagueArrivalPhase(w, new Date("2026-11-05T01:30:00Z")), "started");
  // 06:30 and 07:59 in Zagreb (winter time, UTC+1) still the night; 08:00 it is over
  assert.equal(leagueArrivalPhase(w, new Date("2026-11-05T05:30:00Z")), "started");
  assert.equal(leagueArrivalPhase(w, new Date("2026-11-05T06:59:00Z")), "started");
  assert.equal(leagueArrivalPhase(w, new Date("2026-11-05T07:00:00Z")), "over");
  // the screens get the times as ISO strings
  assert.equal(leagueArrivalPhase({opens: w.opens.toISOString(), start: w.start.toISOString(), closes: w.closes.toISOString()}, new Date("2026-11-04T18:45:00Z")), "open");
  // summer time: 19:30 in Zagreb is 17:30 UTC
  assert.equal(leagueArrivalWindow("2026-07-15", "19:30")!.start.toISOString(), "2026-07-15T17:30:00.000Z");
  // a night without a start time has no confirmation
  assert.equal(leagueArrivalWindow("2026-11-04", null), null);
});

test("with an Okupljanje, Tu smo opens then; one that isn't before the start doesn't count", () => {
  const w = leagueArrivalWindow("2026-11-04", "20:00", "19:00")!;
  assert.equal(w.opens.toISOString(), "2026-11-04T18:00:00.000Z");
  assert.equal(w.start.toISOString(), "2026-11-04T19:00:00.000Z");
  assert.equal(leagueArrivalPhase(w, new Date("2026-11-04T18:10:00Z")), "open");
  // at or after the start: half an hour before, as without one
  assert.equal(leagueArrivalWindow("2026-11-04", "20:00", "20:00")!.opens.toISOString(), "2026-11-04T18:30:00.000Z");
  assert.equal(leagueArrivalWindow("2026-11-04", "20:00", "21:00")!.opens.toISOString(), "2026-11-04T18:30:00.000Z");
  assert.equal(leagueArrivalWindow("2026-11-04", "20:00", null)!.opens.toISOString(), "2026-11-04T18:30:00.000Z");
  // an Okupljanje without a Početak still has no confirmation
  assert.equal(leagueArrivalWindow("2026-11-04", null, "19:00"), null);
});

test("a team is here while it has come and hasn't left", () => {
  assert.equal(isHere(null), false);
  assert.equal(isHere({left_at: null}), true);
  assert.equal(isHere({left_at: "2026-11-04T21:10:00.000Z"}), false);
});

test("Tu smo works once the window is open; leaving is Ipak otkazujemo before the start while no Kolo is out, Odlazimo after the start or once a Kolo is out (DECISIONS 119.8)", () => {
  assert.equal(arrivalEffect("before", "confirm", false), "not_open");
  assert.equal(arrivalEffect("open", "confirm", false), "arrive");
  assert.equal(arrivalEffect("open", "confirm", true), "none");
  assert.equal(arrivalEffect("started", "confirm", false), "arrive");
  assert.equal(arrivalEffect("over", "confirm", false), "over");
  assert.equal(arrivalEffect("open", "leave", true), "withdraw");
  // switched on by the admin before the window opened
  assert.equal(arrivalEffect("before", "leave", true), "withdraw");
  assert.equal(arrivalEffect("started", "leave", true), "leave");
  // a Kolo out before the start time (published early): the night has begun, Odlazimo leaves (the user, 30.11.)
  assert.equal(arrivalEffect("open", "leave", true, false, false, true), "leave");
  assert.equal(arrivalEffect("open", "leave", true, false, false, false), "withdraw");
  assert.equal(arrivalEffect("started", "leave", false), "none");
  assert.equal(arrivalEffect("over", "leave", true), "over");
});

test("once the night's last round is published Tu smo can't bring a team in; a team already here can still leave", () => {
  assert.equal(lastRoundOut(2, 3), false);
  assert.equal(lastRoundOut(3, 3), true);
  assert.equal(arrivalEffect("started", "confirm", false, true), "last_round");
  assert.equal(arrivalEffect("started", "confirm", false, false), "arrive");
  assert.equal(arrivalEffect("started", "confirm", true, true), "none");
  assert.equal(arrivalEffect("started", "leave", true, true), "leave");
});

test("on a night at two places only a team Podjela placed presses Tu smo; the others ask the admin and can still leave", () => {
  assert.equal(asksAdmin(true, null), true);
  assert.equal(asksAdmin(true, undefined), true);
  assert.equal(asksAdmin(true, 1), false);
  assert.equal(asksAdmin(true, 2), false);
  // a one-place night has no Podjela: every team presses Tu smo as before
  assert.equal(asksAdmin(false, null), false);

  assert.equal(arrivalEffect("open", "confirm", false, false, true), "no_place");
  assert.equal(arrivalEffect("started", "confirm", false, true, true), "no_place");
  // before the window it is still the admin it waits for
  assert.equal(arrivalEffect("before", "confirm", false, false, true), "no_place");
  // a team that came and was taken out of the Podjela since keeps its way out
  assert.equal(arrivalEffect("started", "leave", true, false, true), "leave");
  assert.equal(arrivalEffect("over", "confirm", false, false, true), "over");
});

test("the night is over once its Broj kola are finished: neither Odlazimo nor Tu smo works then", () => {
  assert.equal(nightPlayedOut(2, 3), false);
  assert.equal(nightPlayedOut(3, 3), true);
  // a night that played more than planned is over too
  assert.equal(nightPlayedOut(4, 3), true);
  // a night with its own Broj kola of 4 still runs after 3
  assert.equal(nightPlayedOut(3, 4), false);
  assert.equal(arrivalEffect("over", "leave", true), "over");
  assert.equal(arrivalEffect("over", "confirm", false), "over");
});

// Tonight's night is over (DECISIONS 104): Dnevni poredak's medals and Potvrda dolaska end when the place has played its
// Broj kola, not merely when every table is closed between two Kolos
const table = (round_number: number, open: boolean, location_slot: number | null = null) => ({round_number, open, location_slot});
const oneplace = {planned_rounds: 3, two_places: false};

test("a night with every table closed after Kolo 2 of 3 isn't over; after Kolo 3 it is", () => {
  const two = [table(1, false), table(1, false), table(2, false), table(2, false)];
  assert.deepEqual(placeKolos(two, null), {published: 2, finished: 2});
  assert.equal(tonightOver(two, oneplace, null), false);
  assert.equal(tonightOver([...two, table(3, false), table(3, true)], oneplace, null), false);
  assert.equal(tonightOver([...two, table(3, false), table(3, false)], oneplace, null), true);
  // no table yet: not over
  assert.equal(tonightOver([], oneplace, null), false);
});

test("a Kolo beyond the night's Broj kola keeps it going until it is played", () => {
  const three = [1, 2, 3].map((n) => table(n, false));
  assert.equal(tonightOver([...three, table(4, true)], oneplace, null), false);
  assert.equal(tonightOver([...three, table(4, false)], oneplace, null), true);
  // Potvrda dolaska reads the same: 3 of 3 finished but a 4th published and open is not the end
  assert.equal(nightPlayedOut(3, 3, 4), false);
  assert.equal(nightPlayedOut(4, 3, 4), true);
});

test("on a two-place night each place plays the whole night's Broj kola, and Sve ends once both have (Treseta)", () => {
  // Kartaš (1) and Lanterna (2) each play the night's 3 (Treseta: Broj kola is the whole night's)
  const night = {planned_rounds: 3, two_places: true};
  const tables = [table(1, false, 1), table(2, false, 1), table(3, false, 1), table(1, false, 2), table(2, false, 2)];
  assert.equal(tonightOver(tables, night, 1), true);
  assert.equal(tonightOver(tables, night, 2), false);
  assert.equal(tonightOver(tables, night, null), false);
  assert.equal(tonightOver([...tables, table(3, false, 2)], night, null), true);
});

test("a night with tables but no night row ends when every table is closed, as before", () => {
  assert.equal(tonightOver([table(1, false), table(1, false)], null, null), true);
  assert.equal(tonightOver([table(1, false), table(1, true)], null, null), false);
  // a table read without open counts as open
  assert.equal(tonightOver([{round_number: 1}], null, null), false);
});

test("Dnevni poredak's medals: an earlier night has them; tonight's come after its last Kolo, and not while the nights load", () => {
  const between = [table(1, false), table(2, false)];
  const done = [...between, table(3, false)];
  const nights: {date: string; planned_rounds: number; second_location: unknown}[] = [{date: "2026-11-18", planned_rounds: 3, second_location: null}];
  const ask = (tables: typeof done, n: typeof nights | null, tonight = true) => nightMedalsUp({tonight, tables, nights: n, date: "2026-11-18", place: null});
  assert.equal(ask(between, nights, false), true);
  assert.equal(ask(between, nights), false);
  assert.equal(ask(done, nights), true);
  // the nights not loaded (yet, or the request failed): no medals tonight, not "every table closed"
  assert.equal(ask(between, null), false);
  assert.equal(ask(done, null), false);
  // a night with tables but no row of its own: every table closed, as before
  assert.equal(ask(between, []), true);
  // Sve on a two-place night: both places, each with the night's Broj kola (Treseta)
  const two = [{...nights[0], planned_rounds: 1, second_location: {name: "Lanterna"}}];
  assert.equal(nightMedalsUp({tonight: true, tables: [table(1, false, 1), table(1, true, 2)], nights: two, date: "2026-11-18", place: null}), false);
  assert.equal(nightMedalsUp({tonight: true, tables: [table(1, false, 1), table(1, true, 2)], nights: two, date: "2026-11-18", place: 1}), true);
  assert.equal(nightMedalsUp({tonight: true, tables: [table(1, false, 1), table(1, false, 2)], nights: two, date: "2026-11-18", place: null}), true);
});

test("Novo kolo opens with tonight's Okupljanje; on a day the league doesn't play it shows its next night, closed until that one's (DECISIONS 153)", () => {
  // Piatnik on 14.12. (a Monday, no night) with 16.12. top 15 in Datumi, Okupljanje 18:30, start 19:00
  const window = leagueArrivalWindow("2026-12-16", "19:00", "18:30");
  const monday = novoKoloNight("2026-12-14", {night: "2026-12-16", window}, new Date("2026-12-14T13:00:00.000Z"));
  assert.equal(monday.night, "2026-12-16");
  assert.equal(monday.opens?.toISOString(), "2026-12-16T17:30:00.000Z");
  // that night: closed until 18:30, open from it
  assert.equal(novoKoloNight("2026-12-16", {night: "2026-12-16", window}, new Date("2026-12-16T17:29:00.000Z")).opens?.toISOString(), "2026-12-16T17:30:00.000Z");
  assert.equal(novoKoloNight("2026-12-16", {night: "2026-12-16", window}, new Date("2026-12-16T17:30:00.000Z")).opens, null);
  // tonight without a start time is open all night; a later one opens on its day at 08:00
  assert.deepEqual(novoKoloNight("2026-12-16", {night: "2026-12-16", window: null}, new Date("2026-12-16T09:00:00.000Z")), {night: "2026-12-16", window: null, opens: null});
  assert.equal(novoKoloNight("2026-12-14", {night: "2026-12-16", window: null}, new Date("2026-12-14T13:00:00.000Z")).opens?.toISOString(), "2026-12-16T07:00:00.000Z");
  // a league with no night in Datumi from tonight on plays any night, as in 146
  assert.deepEqual(novoKoloNight("2026-12-14", null, new Date("2026-12-14T13:00:00.000Z")), {night: "2026-12-14", window: null, opens: null});
});

test("Novo kolo before Okupljanje says when Dolazak and Kreiraj kolo open: tonight's Okupljanje, or the league's next night (DECISIONS 154)", () => {
  const tonight = novoKoloClosed("2026-12-16", new Date("2026-12-16T17:30:00.000Z"), true, true);
  assert.equal(tonight.title, "Okupljanje u\u00a018:30");
  assert.equal(tonight.wait, "Dolazak od okupljanja u 18:30");
  assert.equal(tonight.refusal, "Dolasci i kolo čekaju okupljanje u 18:30.");
  assert.match(tonight.text, /Pomakni okupljanje u Datumima\.$/);
  const later = novoKoloClosed("2026-12-16", new Date("2026-12-16T17:30:00.000Z"), false, true);
  assert.equal(later.eyebrow, "Liga večeras ne igra");
  assert.equal(later.title, "Okupljanje sri 16. 12. u\u00a018:30");
  assert.equal(later.wait, "Dolazak od okupljanja, sri 16. 12. u 18:30");
  assert.equal(later.note, "Liga večeras ne igra, ovo je njezina sljedeća večer. Dolaske potvrđuješ i kolo kreiraš od okupljanja.");
  assert.equal(later.refusal, "Liga večeras ne igra. Dolasci i kolo čekaju okupljanje, sri 16. 12. u 18:30.");
  const untimed = novoKoloClosed("2026-12-16", new Date("2026-12-16T07:00:00.000Z"), false, false);
  assert.equal(untimed.title, "Sljedeća večer sri 16. 12.");
  assert.equal(untimed.wait, "Dolazak od sri 16. 12.");
  assert.equal(untimed.refusal, "Liga večeras ne igra. Dolasci i kolo čekaju sljedeću večer, sri 16. 12.");
});
