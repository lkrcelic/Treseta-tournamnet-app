// Turnir · Prijave as one table (Claude Design "Ekipe večeri" K3, DECISIONS 148): the teams in, the waiting list and
// Obrisane prijave in one list, each with its Prijava, its Dolazak in the league's words (DECISIONS 146: Tu · 17:42,
// Nije potvrdila, Otišla · 19:40) and the one button beside it (Potvrdi dolazak → Otišli → Vrati ekipu). Framework
// free so it can be unit tested.

import type {AdminTournament, EntryExclusion, RemovedEntryView, TournamentEntryView} from "@/app/_interfaces/tournament";
import {leagueClock} from "@/app/_lib/dates";
import {dayMonth} from "./burza";
import type {ArrivalStatusView} from "./teamTag";
import {matchesQuery} from "./text";

// "Isključena · nedolazak K3", "Isključena · preskočen K2", "Otišla · K3", "Isključena · K3"
export function exclusionLabel(x: EntryExclusion): string {
  const k = x.kolo ? ` K${x.kolo}` : "";
  if (x.reason === "NO_SHOW") return `Isključena · nedolazak${k}`;
  if (x.reason === "SKIPPED") return `Isključena · preskočen${k}`;
  if (x.reason === "LEFT") return `Otišla${k ? ` ·${k}` : ""}`;
  return `Isključena${k ? ` ·${k}` : ""}`;
}

// Poredak: "Isključena nakon Kola 3 · nedolazak", "Otišla nakon Kola 2"
// What a player reads when the organizer took the team out (Isključi ekipu of before, or Otišli once Kolo 1 is out):
// the title and the last line, how to get back
export function organizerExclusion(x: EntryExclusion, team: string): {title: string; back: string} {
  const after = `nakon Kola ${x.kolo ?? 1}`;
  return x.reason === "LEFT"
    ? {title: `Organizator je označio da je ekipa ${team} otišla ${after}.`, back: "Ako ste još tu, javite se organizatoru: može vas vratiti u turnir."}
    : {title: `Organizator je isključio ekipu ${team} ${after}.`, back: "Ako je greška, organizator vas može vratiti u turnir."};
}

export function exclusionAfter(x: EntryExclusion): string {
  if (x.reason === "LEFT") return `Otišla nakon Kola ${x.kolo ?? 1}`;
  const why = x.reason === "NO_SHOW" ? " · nedolazak" : x.reason === "SKIPPED" ? " · preskočen meč" : "";
  return `Isključena nakon Kola ${x.kolo ?? 1}${why}`;
}

const clock = (iso: string) => leagueClock(new Date(iso));

// A team's Dolazak. Otišla: the admin's Otišli after Kolo 1 (an exclusion), or before it, or the team's Odlazimo; an
// exclusion of another kind reads as it always has. title: who did it, for a hover.
export function entryArrival(e: TournamentEntryView): ArrivalStatusView {
  if (e.excluded?.reason === "LEFT") return {state: "left", label: `Otišla · ${clock(e.excluded.at)}`, title: `Označio organizator · ${exclusionAfter(e.excluded)}`};
  if (e.excluded) return {state: "left", label: exclusionLabel(e.excluded), title: exclusionAfter(e.excluded)};
  if (e.left_at) return {state: "left", label: `Otišla · ${clock(e.left_at)}`};
  if (e.arrival) return {state: "here", label: `Tu · ${clock(e.arrival.at)}`, title: e.arrival.admin ? "Označio organizator" : `Potvrdio ${e.arrival.by ?? "igrač"}`};
  return {state: "none", label: "Nije potvrdila"};
}

// What the button beside it asks for: Vrati ekipu brings an excluded team back (its Kolos played stay), anything else
// sets the arrival (the server makes Otišli after Kolo 1 an exclusion)
export function arrivalRequest(e: TournamentEntryView, here: boolean): {arrived: boolean} | {excluded: false} {
  return here && e.excluded ? {excluded: false} : {arrived: here};
}

type Day = Pick<AdminTournament, "phase" | "day" | "started_at">;

// Dolazak says something from the tournament's day on (Tu smo is open, or the start time has passed) and once it has
// started; before that every team would read Nije potvrdila, so the column says when confirmation opens instead
export const arrivalsOn = (t: Day) => t.phase !== "cancelled" && (t.started_at != null || (t.day != null && t.day.phase !== "before"));

export function arrivalPlaceholder(t: Day): {label: string; title?: string} {
  if (t.phase === "cancelled" || !t.day) return {label: "—"};
  return {label: `Potvrda od ${clock(t.day.opens)}`, title: `Potvrda dolaska otvara se ${dayMonth(t.day.opens)} u ${clock(t.day.opens)}`};
}

export type PrijaveRow = {kind: "entry"; e: TournamentEntryView; waiting: boolean} | {kind: "removed"; r: RemovedEntryView};

// The teams in (in sign-up order), then the waiting list (its order), then Obrisane prijave (the latest first)
export function prijaveRows(t: Pick<AdminTournament, "entries" | "waiting_list" | "removed">): PrijaveRow[] {
  return [
    ...t.entries.map((e) => ({kind: "entry" as const, e, waiting: false})),
    ...t.waiting_list.map((e) => ({kind: "entry" as const, e, waiting: true})),
    ...t.removed.map((r) => ({kind: "removed" as const, r})),
  ];
}

// The phone's Prijave tab (DECISIONS 150): its three lists, shown in the computer's order (the teams in, Lista čekanja,
// Obrisane prijave). A cancelled tournament keeps only who was signed up and the removed ones, as before: no waiting list.
export function phonePrijave(t: Pick<AdminTournament, "phase" | "entries" | "waiting_list" | "removed">) {
  return {entries: t.entries, waiting: t.phase === "cancelled" ? [] : t.waiting_list, removed: t.removed};
}

// Prijava: "Prijavljena", "Lista čekanja 2.", "Obrisana · 10. 12." (the admin's bin) or "Odjavila se · 9. 12."
export function prijavaLabel(row: PrijaveRow): {label: string; title: string} {
  if (row.kind === "removed") {
    const {removed_at: at, by_admin: admin} = row.r;
    return {
      label: `${admin ? "Obrisana" : "Odjavila se"} · ${dayMonth(at)}`,
      title: admin ? `Prijavu je obrisao organizator ${dayMonth(at)} u ${clock(at)}` : `Ekipa se odjavila ${dayMonth(at)} u ${clock(at)}`,
    };
  }
  const signed = `Prijavljena ${dayMonth(row.e.registered_at)} u ${clock(row.e.registered_at)}`;
  return {label: row.waiting ? `Lista čekanja ${row.e.position ?? ""}.` : "Prijavljena", title: signed};
}

export type PrijaveFilter = "all" | "here" | "away" | "waiting" | "removed" | "unpaid";

// Sve: every team, Obrisane prijave below the rest; Tu / Nisu tu: the teams in and waiting by their Dolazak; Ispali bez
// repasaža (Švicarac + playoff, FD6): the teams out of Glavna whose repasaž can still be switched on (unpaid)
export function inPrijaveFilter(row: PrijaveRow, filter: PrijaveFilter, unpaid: ReadonlySet<number> = new Set()): boolean {
  if (filter === "all") return true;
  if (filter === "removed") return row.kind === "removed";
  if (row.kind === "removed") return false;
  if (filter === "unpaid") return unpaid.has(row.e.team_id);
  if (filter === "waiting") return row.waiting;
  const here = entryArrival(row.e).state === "here";
  return filter === "here" ? here : !here;
}

// The search: the team's name or a player's name or username
export function matchesRow(row: PrijaveRow, query: string): boolean {
  const name = row.kind === "entry" ? row.e.team_name : row.r.team_name;
  const players = row.kind === "entry" ? row.e.players : row.r.players;
  return matchesQuery(`${name} ${players.map((p) => `${p.name} ${p.username}`).join(" ")}`, query);
}

// The filters' counts (Sve counts the teams in and waiting, not the removed ones) and the tiles: Tu and Nije potvrdilo
// over the teams in, Lista čekanja · tu over the waiting ones
export function prijaveCounts(rows: readonly PrijaveRow[]) {
  const entries = rows.filter((r): r is Extract<PrijaveRow, {kind: "entry"}> => r.kind === "entry");
  const state = (r: (typeof entries)[number]) => entryArrival(r.e).state;
  const inTeams = entries.filter((r) => !r.waiting);
  const waiting = entries.filter((r) => r.waiting);
  return {
    all: entries.length,
    here: entries.filter((r) => state(r) === "here").length,
    away: entries.filter((r) => state(r) !== "here").length,
    waiting: waiting.length,
    removed: rows.length - entries.length,
    inHere: inTeams.filter((r) => state(r) === "here").length,
    notConfirmed: inTeams.filter((r) => state(r) === "none").length,
    waitingHere: waiting.filter((r) => state(r) === "here").length,
  };
}

type Editable = Pick<AdminTournament, "phase" | "started_at" | "signups_open_now">;

// The bin (Obriši prijavu) and Uvrsti (a waiting team in, the limit growing by one when it is full) work until Kolo 1
// is out, as signOff and admitTeam do
export const beforeStart = (t: Editable) => t.phase === "upcoming" && t.started_at == null;

// Vrati prijavu (Dodaj ekipu again): whenever a team can be added, before the start and all through a tournament with
// Otvorene prijave (DECISIONS #88)
export const canAdd = (t: Editable) => t.phase === "upcoming" || (t.phase === "active" && t.signups_open_now);
