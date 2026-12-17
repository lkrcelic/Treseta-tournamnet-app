// Natjecanja, the player's second tab on the phone (REDESIGN_PLAN.md package 3, "Belatronika — navigacija" N1IkoneC3,
// N1Uzivo, N1Zavrseno): leagues and tournaments in one list, tabs Tvoje · Sljedeće · Uživo · Završeno, by month. One
// row a tournament or a league night, with a state on the right (Igraš, Prijavi, Čekanje, Zatvoreno; Stol 7, Prati; the
// team's place, Rezultati, Otkazano). Framework free so it can be unit tested; NatjecanjaList.tsx draws it.

import {count, NOUN} from "./text";
import {liveDayLabel, monthLabel} from "../tournaments";
import {nightListLabel} from "../nightList";

export type NatTab = "tvoje" | "sljedece" | "uzivo" | "zavrseno";
export const NAT_TABS: {key: NatTab; label: string}[] = [
  {key: "tvoje", label: "Tvoje"},
  {key: "sljedece", label: "Sljedeće"},
  {key: "uzivo", label: "Uživo"},
  {key: "zavrseno", label: "Završeno"},
];

// what the list reads of a tournament (TournamentCard)
export type NatTournament = {
  id: number;
  name: string;
  date: string;
  start_time: string | null;
  location: {id?: number | null; name: string | null};
  phase: "upcoming" | "active" | "finished" | "cancelled";
  teams: number;
  max_teams: number | null;
  entries_hidden: boolean;
  registrations_open: boolean;
  signups_open_now: boolean;
  me: {status: "REGISTERED" | "WAITING"; active: boolean; excluded: unknown} | null;
  my_place: number | null;
};

// a league night: time and place as it is played (its own or the league's; placeId: that place, for Karta); rounds: the
// Kolos published that night; myPlace: the player's team's place on it, once played (GET /api/schedule/places); over:
// the night is over (the nights read's `over`: tonight's once played out, DECISIONS 115)
// teams: tonight's teams at the tables (Uživo's "16 ekipa"), null or left out when not known. list: a night for the
// teams on its list only (Ekipe večeri, DECISIONS 147): how many are on it and the N of Odaberi prvih N ("Top 16"; null:
// picked by hand); null or left out: every team's. onList: the player's team is on it (false: the night isn't the
// team's, though the league is)
export type NatNight = {
  date: string;
  time: string | null;
  place: string | null;
  placeId?: number | null;
  otherPlaceId?: number | null;
  rounds: number;
  myPlace?: number | null;
  over?: boolean;
  teams?: number | null;
  list?: {count: number; top: number | null} | null;
  onList?: boolean;
};

export type NatLeague = {
  league_id: number;
  name: string;
  nights: NatNight[];
  // the player's team plays in it
  mine: boolean;
  // tonight's night (the date) when the team has Potvrda dolaska tonight and isn't here (it didn't say Tu smo, or left):
  // it follows the night (Prati), as a tournament's team that isn't playing (the user, 30.11.); null otherwise
  notHere?: string | null;
};

// the player's open table (Početna's single read, useOpenTable): a league's or a tournament's
export type NatTable = {table: number | null; tournamentId: number | null} | null;

export type NatChip =
  | {kind: "igras"}
  | {kind: "prijavi"}
  | {kind: "cekanje"}
  | {kind: "zatvoreno"}
  | {kind: "stol"; table: number}
  | {kind: "prati"}
  | {kind: "mjesto"; place: number}
  | {kind: "rezultati"}
  | {kind: "otkazano"};

export type NatRow = {
  key: string;
  kind: "tournament" | "league";
  // the place it is at (Karta's card lists a place's rows), null when unknown; otherPlaceId: a league night's second
  // place when the viewer's team isn't placed at one of the two (the night is at both)
  placeId: number | null;
  otherPlaceId: number | null;
  date: string;
  time: string | null;
  name: string;
  // beside the name: "Top 16" on a night for the first of the standings (DECISIONS 147)
  tag?: string | null;
  sub: string;
  chip: NatChip | null;
  href: string;
  live: boolean;
};

export type NatGroup = {key: string; label: string; rows: NatRow[]};

const join = (parts: (string | null | false | undefined)[]) => parts.filter(Boolean).join(" · ");

// night: the league night, until 08:00 the next morning (DECISIONS 104); a tournament's day lasts as long
// (tournamentDays), so both are read by it. today: the calendar day, kept for the callers' symmetry with Početna.
// leagueTable / tournamentTable: the player's open tables, for Stol 7 in Uživo.
export function natjecanjaRows(input: {
  tab: NatTab;
  today: string;
  night: string;
  tournaments: NatTournament[];
  leagues: NatLeague[];
  leagueTable?: NatTable;
  tournamentTable?: NatTable;
}): NatRow[] {
  const {tab, night, tournaments, leagues, leagueTable = null, tournamentTable = null} = input;
  const rows: NatRow[] = [];
  // the open league table has no league with it: it is that league's only when one league of the player's is played
  // tonight (two at once: Igraš on both)
  const liveMine = leagues.filter((l) => l.mine && l.nights.some((n) => tabOfNight(n, night) === "uzivo"));
  const leagueStol = liveMine.length === 1 && leagueTable?.table != null ? leagueTable.table : null;

  for (const t of tournaments) {
    const where = tabOfTournament(t, night);
    if (!where || !(where === tab || (tab === "tvoje" && where === "sljedece" && t.me != null))) continue;
    rows.push({
      key: `t${t.id}`,
      kind: "tournament",
      placeId: t.location.id ?? null,
      otherPlaceId: null,
      date: t.date,
      time: t.start_time,
      name: t.name,
      sub: tournamentSub(t, where),
      chip: tournamentChip(t, where, tournamentTable),
      href: `/turniri/${t.id}`,
      live: where === "uzivo",
    });
  }

  for (const l of leagues) {
    const sorted = [...l.nights].sort((a, b) => a.date.localeCompare(b.date));
    // "7. okupljanje": the nights the league gathered, so far (a night without a Kolo didn't)
    let gathered = 0;
    sorted.forEach((n) => {
      if (n.rounds > 0 && n.date <= night) gathered++;
      const where = tabOfNight(n, night);
      // a night for selected teams is the player's only when their team is on its list (DECISIONS 147)
      const mine = l.mine && (n.list == null || n.onList !== false);
      if (!where || !(where === tab || (tab === "tvoje" && where === "sljedece" && mine))) return;
      rows.push({
        key: `l${l.league_id}-${n.date}`,
        kind: "league",
        placeId: n.placeId ?? null,
        otherPlaceId: n.otherPlaceId ?? null,
        date: n.date,
        time: n.time,
        name: l.name,
        tag: where === "sljedece" && n.list?.top != null ? `Top ${n.list.top}` : null,
        sub: where === "zavrseno" ? join([`${gathered}. okupljanje`, n.place]) : where === "uzivo" ? join([n.teams ? count(n.teams, NOUN.ekipa) : null, n.place]) : nextSub(n, mine),
        chip: where === "uzivo" ? (mine && leagueStol != null ? {kind: "stol", table: leagueStol} : mine && l.notHere !== n.date ? {kind: "igras"} : {kind: "prati"}) : where === "zavrseno" ? endChip(n) : mine ? {kind: "igras"} : n.list ? {kind: "zatvoreno"} : null,
        // TEMPORARY until the league sign-up flow is designed (answer 21): a league opens its standings, no Prijavi.
        // Tonight's opens the night's Dnevni poredak; a played night its start screen (Završeno natjecanje, DECISIONS 176)
        href: where === "uzivo" ? `/league/${l.league_id}/daily-standings` : where === "zavrseno" ? `/league/${l.league_id}/okupljanje/${n.date}` : `/league/${l.league_id}/standings`,
        live: where === "uzivo",
      });
    });
  }

  // what is to come nearest first; what is played and what is over newest first. In Uživo the player's own come first
  // within each day (Stol N, Igraš), as the canvas's N1Uzivo has them, then the rest (the days stay together: Danas, Jučer)
  const asc = tab === "sljedece" || tab === "tvoje";
  const mine = (r: NatRow) => (tab === "uzivo" && (r.chip?.kind === "stol" || r.chip?.kind === "igras") ? 0 : 1);
  return rows.sort((a, b) => (asc ? 1 : -1) * a.date.localeCompare(b.date) || mine(a) - mine(b) || (asc ? 1 : -1) * ((a.time ?? "").localeCompare(b.time ?? "") || a.name.localeCompare(b.name, "hr")));
}

// A night still to come: its time and place; a night for selected teams says how many play it, and to a team off its
// list (or anyone outside the league) that it is closed, as a tournament with closed sign-ups (canvas N1, N2)
function nextSub(n: NatNight, mine: boolean): string {
  if (!n.list) return join([n.time, n.place]);
  const teams = nightListLabel(n.list.count, true);
  return mine ? join([n.time, teams, n.place]) : join([n.time, "prijave zatvorene", teams]);
}

// a played night: the team's place when it played that night (the user, 29.11.), otherwise Rezultati
function endChip(n: NatNight): NatChip {
  return n.myPlace != null && n.myPlace > 0 ? {kind: "mjesto", place: n.myPlace} : {kind: "rezultati"};
}

// Sljedeće: still to come (a tournament not started, its day today or later, the day lasting until 08:00 as
// tournamentDays has it); Uživo: being played; Završeno: over or cancelled. A tournament whose day passed without
// starting is in none.
export function tabOfTournament(t: Pick<NatTournament, "phase" | "date">, night: string): NatTab | null {
  if (t.phase === "active") return "uzivo";
  if (t.phase === "finished" || t.phase === "cancelled") return "zavrseno";
  return t.date >= night ? "sljedece" : null;
}

// The places a night is at, for Karta: the player's team's once Podjela has placed it (the second, or the first);
// otherwise the night's place and, on a night at two places, the second one too
export function nightPlaceIds(
  row: {date: string; place: {id?: number} | null; second_location: {id?: number} | null},
  mine: {slots: Record<string, number>; secondPlaces: Record<string, {id?: number}>} | null
): {placeId: number | null; otherPlaceId: number | null} {
  const slot = mine?.slots[row.date];
  if (mine && slot === 2 && mine.secondPlaces[row.date]) return {placeId: mine.secondPlaces[row.date].id ?? null, otherPlaceId: null};
  if (mine && slot === 1) return {placeId: row.place?.id ?? null, otherPlaceId: null};
  return {placeId: row.place?.id ?? null, otherPlaceId: row.second_location?.id ?? null};
}

// A night's place as the list shows it: the player's team on a night at two places plays at its own once Podjela has
// placed it at the second (placeOfTeam); otherwise, and for everyone else, the night's place
export function nightPlace(row: {date: string; place: {name: string} | null}, mine: {slots: Record<string, number>; secondPlaces: Record<string, {name: string}>} | null): string | null {
  if (mine && mine.slots[row.date] === 2 && mine.secondPlaces[row.date]) return mine.secondPlaces[row.date].name;
  return row.place?.name ?? null;
}

// A league night: Uživo tonight once a Kolo is out, until it is played out (every place its Broj kola, the user 29.11.,
// as a tournament leaves when its last Kolo is played) or 08:00 comes; Završeno once played out or past and played;
// Sljedeće when it is still to come and has its time and its place (answer 22; tonight before its first Kolo too). A
// past night without a Kolo, or a coming one without a time or a place, is in none.
export function tabOfNight(n: NatNight, night: string): NatTab | null {
  if (n.date === night && n.rounds > 0) return n.over ? "zavrseno" : "uzivo";
  if (n.date < night) return n.rounds > 0 ? "zavrseno" : null;
  return n.time && n.place ? "sljedece" : null;
}

function tournamentSub(t: NatTournament, where: NatTab): string {
  const place = t.location.name;
  const teams = t.entries_hidden ? null : t.max_teams != null && where === "sljedece" ? `${t.teams}/${t.max_teams}` : count(t.teams, NOUN.ekipa);
  if (where === "zavrseno") return join([place, t.phase === "cancelled" ? null : teams]);
  if (where === "uzivo") return join([teams, place]);
  // sign-ups closed and not in it: says so instead of the count (N1IkoneC3's Kup Sesveta; the app has no date they
  // open, so "prijave zatvorene", its own words, rather than the canvas's "još nisu otvorene")
  if (!t.registrations_open && !t.me) return join([t.start_time, "prijave zatvorene", place]);
  return join([t.start_time, teams, place]);
}

function tournamentChip(t: NatTournament, where: NatTab, table: NatTable): NatChip | null {
  if (where === "zavrseno") return t.phase === "cancelled" ? {kind: "otkazano"} : t.my_place != null ? {kind: "mjesto", place: t.my_place} : {kind: "rezultati"};
  if (where === "uzivo") {
    // the player's open table of it first: a team that said Odlazimo nakon ovog kola is no longer active but still
    // plays the table it sits at
    if (table?.tournamentId === t.id && table.table != null) return {kind: "stol", table: table.table};
    const plays = t.me?.status === "REGISTERED" && t.me.active && !t.me.excluded;
    if (plays) return {kind: "igras"};
    // one being played with Otvorene prijave (DECISIONS #88) is still open to a team that isn't in it, as on Početna
    // (the user, 30.11.)
    return t.me == null && t.signups_open_now ? {kind: "prijavi"} : {kind: "prati"};
  }
  if (t.me?.status === "REGISTERED") return {kind: "igras"};
  if (t.me?.status === "WAITING") return {kind: "cekanje"};
  if (t.signups_open_now) return !t.entries_hidden && t.max_teams != null && t.teams >= t.max_teams ? {kind: "cekanje"} : {kind: "prijavi"};
  return t.registrations_open ? null : {kind: "zatvoreno"};
}

// The rows by month ("Studeni", with the year when it isn't this one: monthLabel), in the rows' order; Uživo by day
// (Danas, Jučer for a tournament that went on, then the date: liveDayLabel, as /turniri/uzivo). night: the day now.
export function natjecanjaGroups(rows: NatRow[], tab: NatTab, night: string): NatGroup[] {
  const groups: NatGroup[] = [];
  for (const r of rows) {
    const key = tab === "uzivo" ? r.date : r.date.slice(0, 7);
    const last = groups[groups.length - 1];
    if (last?.key === key) last.rows.push(r);
    else groups.push({key, label: tab === "uzivo" ? liveDayLabel(r.date, night) : monthLabel(r.date, night), rows: [r]});
  }
  return groups;
}

// The place's pill has a medal for the first three places (the user, 29.11.: "medal if I was top 3"), gold, silver or
// bronze; null from the fourth on
export function placeMedal(place: number): 0 | 1 | 2 | null {
  return place >= 1 && place <= 3 ? ((place - 1) as 0 | 1 | 2) : null;
}

// What a state says: on its pill and for screen readers (the row's name). The pill has no words (the user, 8.12., DECISIONS
// 142): a place is "#37", a medal's place (the first three) only its number beside the medal, a table its number beside
// the table; every other state is its icon alone (text null). The words stay in `aria`.
export function chipLabel(c: NatChip): {text: string | null; aria: string} {
  switch (c.kind) {
    case "igras":
      return {text: null, aria: "Igraš"};
    case "prijavi":
      return {text: null, aria: "Prijave otvorene"};
    case "cekanje":
      return {text: null, aria: "Popunjeno, lista čekanja"};
    case "zatvoreno":
      return {text: null, aria: "Prijave zatvorene"};
    case "stol":
      return {text: String(c.table), aria: `Igraš, stol ${c.table}`};
    case "prati":
      return {text: null, aria: "Prati uživo"};
    case "mjesto":
      return {text: placeMedal(c.place) == null ? `#${c.place}` : String(c.place), aria: `Vaše mjesto: ${c.place}.`};
    case "rezultati":
      return {text: null, aria: "Rezultati"};
    case "otkazano":
      return {text: null, aria: "Otkazano"};
  }
}

// A league team's night it doesn't play on (NatLeague.notHere), from the player's schedule entry for the league:
// tonight's night (`night`) when the team has Potvrda dolaska tonight and didn't say Tu smo or left, and when tonight's
// night has a start time (so Potvrda dolaska) but the team's card is gone, because its place has played its Broj kola
// while the night's other place plays on (myTonight drops it); null when it is here, or the night has no start time
// (every team plays)
export function notHereNight(
  mine: {nights: string[]; times: Record<string, string>; arrival?: {night: string; arrival: {here: boolean} | null}} | null | undefined,
  night: string
): string | null {
  if (!mine) return null;
  if (mine.arrival) return mine.arrival.arrival?.here ? null : mine.arrival.night;
  return mine.nights.includes(night) && mine.times[night] ? night : null;
}

// Moj profil's Moja natjecanja: Završeno's rows the player's team played, with the place it took (a tournament it
// finished in, a league night it played); a cancelled tournament or a night it missed isn't one of them. Same rows,
// same order, so natjecanjaGroups(rows, "zavrseno", night) groups them by month as Završeno does.
export function mojaNatjecanja(input: Omit<Parameters<typeof natjecanjaRows>[0], "tab">): NatRow[] {
  return natjecanjaRows({...input, tab: "zavrseno"}).filter((r) => r.chip?.kind === "mjesto");
}

// Moja natjecanja shows the last five until Prikaži sve (the user, 17.12.: "zadnjih 5"); hidden: how many more there are
export const MOJA_NATJECANJA_PRVIH = 5;
export function mojaNatjecanjaShown(rows: NatRow[], all: boolean): {rows: NatRow[]; hidden: number} {
  if (all || rows.length <= MOJA_NATJECANJA_PRVIH) return {rows, hidden: 0};
  return {rows: rows.slice(0, MOJA_NATJECANJA_PRVIH), hidden: rows.length - MOJA_NATJECANJA_PRVIH};
}
