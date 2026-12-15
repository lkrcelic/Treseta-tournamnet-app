import assert from "node:assert/strict";
import {test} from "node:test";
import type {RemovedEntryView, TournamentEntryView} from "@/app/_interfaces/tournament";
import {
  arrivalPlaceholder,
  arrivalRequest,
  arrivalsOn,
  beforeStart,
  canAdd,
  entryArrival,
  exclusionAfter,
  exclusionLabel,
  inPrijaveFilter,
  organizerExclusion,
  matchesRow,
  phonePrijave,
  prijavaLabel,
  PrijaveFilter,
  prijaveCounts,
  prijaveRows,
} from "@/app/_lib/ui/tournamentPrijave";

// Turnir · Prijave as one table (DECISIONS 148): Dolazak in the league's words, Otišla before and after Kolo 1, the
// waiting list and Obrisane prijave in the same list, its filters and counts

// 12. 12. is winter time in Zagreb: UTC + 1
const at = (clock: string) => `2026-12-12T${clock}:00.000Z`;

function entry(id: number, over: Partial<TournamentEntryView> = {}): TournamentEntryView {
  return {
    team_id: id,
    team_name: `Ekipa ${id}`,
    photo_url: null,
    players: [{id: id * 10, name: `Igrač ${id}`, photo_url: null, username: `igrac${id}`}],
    rating: null,
    status: "REGISTERED",
    registered_at: "2026-12-03T09:15:00.000Z",
    position: null,
    mine: false,
    arrival: null,
    left_at: null,
    active: true,
    excluded: null,
    ...over,
  };
}

const removed = (id: number, over: Partial<RemovedEntryView> = {}): RemovedEntryView => ({
  team_id: id,
  team_name: `Ekipa ${id}`,
  players: [],
  removed_at: "2026-12-10T13:32:00.000Z",
  by_admin: true,
  ...over,
});

test("Dolazak: Tu with the time and who confirmed, Nije potvrdila, and Otišla with the time", () => {
  assert.deepEqual(entryArrival(entry(1, {arrival: {at: at("16:42"), by: "Marko", admin: false}})), {state: "here", label: "Tu · 17:42", title: "Potvrdio Marko"});
  assert.deepEqual(entryArrival(entry(1, {arrival: {at: at("16:42"), by: null, admin: true}})), {state: "here", label: "Tu · 17:42", title: "Označio organizator"});
  assert.deepEqual(entryArrival(entry(1)), {state: "none", label: "Nije potvrdila"});
  // Otišli before Kolo 1, or the team's Odlazimo (which keeps its arrival): Otišla wins over Tu
  assert.equal(entryArrival(entry(1, {left_at: at("18:40")})).label, "Otišla · 19:40");
  assert.equal(entryArrival(entry(1, {arrival: {at: at("16:42"), by: "Marko", admin: false}, left_at: at("18:40")})).state, "left");
});

test("Dolazak of an excluded team: Otišla after Kolo 1 with its time, the other reasons as before", () => {
  const left = entry(1, {excluded: {at: at("18:40"), kolo: 2, reason: "LEFT"}, arrival: {at: at("16:42"), by: null, admin: true}});
  assert.deepEqual(entryArrival(left), {state: "left", label: "Otišla · 19:40", title: "Označio organizator · Otišla nakon Kola 2"});
  assert.deepEqual(entryArrival(entry(1, {excluded: {at: at("18:40"), kolo: 3, reason: "NO_SHOW"}})), {state: "left", label: "Isključena · nedolazak K3", title: "Isključena nakon Kola 3 · nedolazak"});
  assert.equal(exclusionLabel({at: at("18:40"), kolo: 2, reason: "SKIPPED"}), "Isključena · preskočen K2");
  assert.equal(exclusionLabel({at: at("18:40"), kolo: 2, reason: "LEFT"}), "Otišla · K2");
  assert.equal(exclusionLabel({at: at("18:40"), kolo: null, reason: "ADMIN"}), "Isključena");
  assert.equal(exclusionAfter({at: at("18:40"), kolo: 4, reason: "ADMIN"}), "Isključena nakon Kola 4");
  assert.equal(exclusionAfter({at: at("18:40"), kolo: 1, reason: "LEFT"}), "Otišla nakon Kola 1");
});

test("the player reads that the organizer marked the team gone (Otišli after Kolo 1), or took it out (Isključi ekipu)", () => {
  assert.deepEqual(organizerExclusion({at: at("18:40"), kolo: 2, reason: "LEFT"}, "Adut"), {
    title: "Organizator je označio da je ekipa Adut otišla nakon Kola 2.",
    back: "Ako ste još tu, javite se organizatoru: može vas vratiti u turnir.",
  });
  assert.deepEqual(organizerExclusion({at: at("18:40"), kolo: 3, reason: "ADMIN"}, "Adut"), {
    title: "Organizator je isključio ekipu Adut nakon Kola 3.",
    back: "Ako je greška, organizator vas može vratiti u turnir.",
  });
});

test("the button asks for the arrival, and Vrati ekipu of an excluded team for its return", () => {
  assert.deepEqual(arrivalRequest(entry(1), true), {arrived: true});
  assert.deepEqual(arrivalRequest(entry(1, {arrival: {at: at("16:42"), by: null, admin: true}}), false), {arrived: false});
  assert.deepEqual(arrivalRequest(entry(1, {left_at: at("18:40")}), true), {arrived: true});
  assert.deepEqual(arrivalRequest(entry(1, {excluded: {at: at("18:40"), kolo: 2, reason: "LEFT"}}), true), {excluded: false});
});

const opens = at("16:30");
const day = (phase: "before" | "open" | "closed") => ({opens, closes: at("17:00"), phase});

test("Dolazak says something from the tournament's day on; before it, when confirmation opens", () => {
  assert.equal(arrivalsOn({phase: "upcoming", day: day("before"), started_at: null}), false);
  assert.deepEqual(arrivalPlaceholder({phase: "upcoming", day: day("before"), started_at: null}), {label: "Potvrda od 17:30", title: "Potvrda dolaska otvara se 12. 12. u 17:30"});
  assert.equal(arrivalsOn({phase: "upcoming", day: day("open"), started_at: null}), true);
  assert.equal(arrivalsOn({phase: "upcoming", day: day("closed"), started_at: null}), true);
  assert.equal(arrivalsOn({phase: "active", day: day("closed"), started_at: at("17:05")}), true);
  // a tournament made before start times (no confirmation) and a cancelled one say nothing
  assert.equal(arrivalsOn({phase: "upcoming", day: null, started_at: null}), false);
  assert.deepEqual(arrivalPlaceholder({phase: "upcoming", day: null, started_at: null}), {label: "—"});
  assert.equal(arrivalsOn({phase: "cancelled", day: day("open"), started_at: null}), false);
  assert.deepEqual(arrivalPlaceholder({phase: "cancelled", day: day("open"), started_at: null}), {label: "—"});
});

const here = {at: at("16:42"), by: "Marko", admin: false};
const t = {
  entries: [entry(1, {arrival: here}), entry(2), entry(3, {left_at: at("18:40")})],
  waiting_list: [entry(4, {status: "WAITING", position: 1, arrival: here}), entry(5, {status: "WAITING", position: 2, team_name: "Šnaps"})],
  removed: [removed(6), removed(7, {by_admin: false, removed_at: "2026-12-09T08:05:00.000Z", team_name: "Fiškal"})],
};

test("one list: the teams in, the waiting list in its order, then Obrisane prijave, each with its Prijava", () => {
  const rows = prijaveRows(t);
  assert.deepEqual(
    rows.map((r) => (r.kind === "entry" ? r.e.team_id : r.r.team_id)),
    [1, 2, 3, 4, 5, 6, 7]
  );
  assert.deepEqual(rows.map((r) => prijavaLabel(r).label), ["Prijavljena", "Prijavljena", "Prijavljena", "Lista čekanja 1.", "Lista čekanja 2.", "Obrisana · 10. 12.", "Odjavila se · 9. 12."]);
  assert.equal(prijavaLabel(rows[0]).title, "Prijavljena 3. 12. u 10:15");
  assert.equal(prijavaLabel(rows[5]).title, "Prijavu je obrisao organizator 10. 12. u 14:32");
  assert.equal(prijavaLabel(rows[6]).title, "Ekipa se odjavila 9. 12. u 9:05");
});

test("the phone's Prijave: the teams in, Lista čekanja and Obrisane prijave; a cancelled tournament has no Lista čekanja", () => {
  const t = {entries: [entry(1), entry(2)], waiting_list: [entry(3, {status: "WAITING", position: 1})], removed: [removed(4)]};
  const ids = (p: ReturnType<typeof phonePrijave>) => [p.entries, p.waiting, p.removed].map((l) => l.map((e) => e.team_id));
  assert.deepEqual(ids(phonePrijave({...t, phase: "upcoming"})), [[1, 2], [3], [4]]);
  assert.deepEqual(ids(phonePrijave({...t, phase: "active"})), [[1, 2], [3], [4]]);
  assert.deepEqual(ids(phonePrijave({...t, phase: "cancelled"})), [[1, 2], [], [4]]);
});

test("the filters, their counts and the tiles: Sve keeps Obrisane prijave below but doesn't count them", () => {
  const rows = prijaveRows(t);
  const ids = (f: PrijaveFilter) => rows.filter((r) => inPrijaveFilter(r, f)).map((r) => (r.kind === "entry" ? r.e.team_id : r.r.team_id));
  assert.deepEqual(ids("all"), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(ids("here"), [1, 4]);
  assert.deepEqual(ids("away"), [2, 3, 5]);
  assert.deepEqual(ids("waiting"), [4, 5]);
  assert.deepEqual(ids("removed"), [6, 7]);
  // Tu and Nije potvrdilo over the teams in (Otišla is neither), Lista čekanja · tu over the waiting ones
  assert.deepEqual(prijaveCounts(rows), {all: 5, here: 2, away: 3, waiting: 2, removed: 2, inHere: 1, notConfirmed: 1, waitingHere: 1});
  // Ispali bez repasaža (Švicarac + playoff): only the teams named unpaid, never a removed one; none without the set
  const unpaid = new Set([2, 3, 6]);
  assert.deepEqual(rows.filter((r) => inPrijaveFilter(r, "unpaid", unpaid)).map((r) => (r.kind === "entry" ? r.e.team_id : r.r.team_id)), [2, 3]);
  assert.deepEqual(ids("unpaid"), []);
});

test("the search goes over the team's name and its players' names and usernames, removed teams too", () => {
  const rows = prijaveRows(t);
  assert.deepEqual(rows.filter((r) => matchesRow(r, "snaps")).length, 1);
  assert.deepEqual(rows.filter((r) => matchesRow(r, "igrac2")).length, 1);
  assert.deepEqual(rows.filter((r) => matchesRow(r, "fiskal")).length, 1);
  assert.equal(rows.filter((r) => matchesRow(r, "")).length, rows.length);
});

test("the bin and Uvrsti until Kolo 1 is out; Vrati prijavu whenever a team can be added", () => {
  assert.equal(beforeStart({phase: "upcoming", started_at: null, signups_open_now: false}), true);
  assert.equal(beforeStart({phase: "active", started_at: at("17:05"), signups_open_now: true}), false);
  assert.equal(beforeStart({phase: "cancelled", started_at: null, signups_open_now: false}), false);
  assert.equal(canAdd({phase: "upcoming", started_at: null, signups_open_now: false}), true);
  assert.equal(canAdd({phase: "active", started_at: at("17:05"), signups_open_now: true}), true);
  assert.equal(canAdd({phase: "active", started_at: at("17:05"), signups_open_now: false}), false);
  assert.equal(canAdd({phase: "finished", started_at: at("17:05"), signups_open_now: false}), false);
});
