// Which Početna the player gets on the phone (REDESIGN_PLAN.md package 2, "Belatronika — navigacija" PocS1a–PocS3*),
// and what is on it. Framework free so it can be unit tested.
//
// - 1: signed up for nothing coming (or no account): Bela blok, then the next competitions
// - 2: signed up for one or more: a blue card each, nearest first, then the next competitions
// - 3: a competition the player is in is being played: its blue box on top and its standings and Kola under it.
//   It starts with the first published Kolo (answer 24): until then the day's card (Potvrdite dolazak, Krećemo uskoro)
//   is among the status 2 cards. A league night is over for the team when its table of the place's last Kolo is
//   closed (Kraj večeri), and then Početna is back to its cards.

import type {LeagueNightRow} from "@/app/_interfaces/league";

export type HomeLeague = {
  league_id: number;
  // the team is active in the league; an inactive team's league still shows its card, after the active ones
  active: boolean;
  nights: string[];
  // the team's evening at its place tonight; absent when the league doesn't play tonight
  tonight?: {night: string; kola: number; lastKoloOut: boolean; lastTable: {kolo: [number, number]} | null};
};

export type HomeTournament = {
  id: number;
  date: string;
  phase: "upcoming" | "active" | "finished" | "cancelled";
  me: {status: "REGISTERED" | "WAITING"} | null;
  signups_open_now: boolean;
};

export type HomeItem<L extends HomeLeague = HomeLeague, T extends HomeTournament = HomeTournament> =
  | {kind: "league"; league: L; night: string}
  | {kind: "tournament"; tournament: T};

export type HomeState<L extends HomeLeague = HomeLeague, T extends HomeTournament = HomeTournament> = {
  status: 1 | 2 | 3;
  // status 3: the competition being played
  live: HomeItem<L, T> | null;
  // status 2: the player's competitions, nearest first (status 3 keeps them for later, unused on screen)
  cards: HomeItem<L, T>[];
};

const dateOf = (item: HomeItem) => (item.kind === "league" ? item.night : item.tournament.date);

// tonight's league night is being played for the team: a Kolo is out at its place, and its table of the last Kolo
// isn't closed yet
export function leagueLive(l: HomeLeague, today: string): boolean {
  const t = l.tonight;
  if (!t || t.night !== today || t.kola === 0) return false;
  const last = t.lastTable;
  return !(t.lastKoloOut && last != null && last.kolo[0] === last.kolo[1]);
}

// the team's next night: tonight's while it lasts, else the first one from today on
function nextNightOf(l: HomeLeague, today: string): string | null {
  return l.nights.find((n) => n >= today) ?? null;
}

// openTable: the player has a table to play or being played, and in which kind of competition (useOpenTable).
// today: the calendar day (a tournament's date); night: the league night, which lasts until 08:00 the next morning
// (DECISIONS 104: after midnight tonight's night is still played), the schedule's `today`
export function homeState<L extends HomeLeague, T extends HomeTournament>(input: {
  signedIn: boolean;
  today: string;
  night?: string;
  leagues: L[];
  tournaments: T[];
  openTable?: "league" | "tournament" | null;
}): HomeState<L, T> {
  const {signedIn, today, leagues, tournaments, openTable = null} = input;
  const night = input.night ?? today;
  if (!signedIn) return {status: 1, live: null, cards: []};

  // active teams first, as Početna always took the next night (nextNight in _lib/league)
  const ordered = [...leagues.filter((l) => l.active), ...leagues.filter((l) => !l.active)];
  const leagueItems: HomeItem<L, T>[] = [];
  for (const league of ordered) {
    const next = nextNightOf(league, night);
    if (next) leagueItems.push({kind: "league", league, night: next});
  }
  const mine = tournaments.filter((t) => t.me != null);
  // a tournament's day lasts as the league night does, until 08:00 (tournamentDays, as Natjecanja): yesterday's that
  // hasn't started stays until then (the user, 30.11.)
  const tournamentItems: HomeItem<L, T>[] = mine
    .filter((t) => t.phase === "active" || (t.phase === "upcoming" && t.date >= night))
    .map((tournament) => ({kind: "tournament", tournament}));

  const liveLeague = leagueItems.find((i) => i.kind === "league" && leagueLive(i.league, night)) ?? null;
  const liveTournament = tournamentItems.find((i) => i.kind === "tournament" && i.tournament.phase === "active") ?? null;
  // both at once (rare): the one whose table is open, else the tournament (its Kola run to a time)
  const live = openTable === "league" ? liveLeague ?? liveTournament : liveTournament ?? liveLeague;

  const cards = [...leagueItems, ...tournamentItems].sort((a, b) => dateOf(a).localeCompare(dateOf(b)));
  if (live) return {status: 3, live, cards};
  if (openTable) {
    // a table open with nothing live by the rules above (a table reopened after the night): its competition's card
    const item = cards.find((i) => i.kind === openTable) ?? null;
    if (item) return {status: 3, live: item, cards};
  }
  return {status: cards.length > 0 ? 2 : 1, live: null, cards};
}

export type NextCompetition =
  | {kind: "tournament"; id: number; date: string}
  | {kind: "league"; league_id: number; night: string};

// "Sljedeća natjecanja" under the cards (answers 30 and 33, DECISIONS 109): tournaments whose sign-ups are open now and
// that the player isn't in (one being played with Otvorene prijave too, DECISIONS #88), and every coming night of the
// leagues the player isn't in that has its time and its place set (a night without either isn't shown), each night a
// row; nearest first, up to `max` (three on Početna, the rest under Sva)
// today: the calendar day (tournaments); night: the league night (until 08:00, DECISIONS 104)
export function nextCompetitions(input: {
  today: string;
  night?: string;
  tournaments: HomeTournament[];
  otherLeagues: {league_id: number; nights: {date: string; time: string | null; place: boolean; played?: boolean}[]}[];
  max?: number;
}): NextCompetition[] {
  const {today, tournaments, otherLeagues, max = 3} = input;
  const night = input.night ?? today;
  const open: NextCompetition[] = tournaments
    .filter((t) => t.me == null && t.signups_open_now && (t.phase === "upcoming" || t.phase === "active") && t.date >= night)
    .map((t) => ({kind: "tournament", id: t.id, date: t.date}));
  const nights: NextCompetition[] = [];
  for (const l of otherLeagues) {
    // tonight's night once its first Kolo is out is played (Natjecanja · Uživo), not coming; a night needs its time,
    // not its place (DECISIONS 223)
    for (const n of l.nights) if (n.date >= night && n.time && !(n.date === night && n.played)) nights.push({kind: "league", league_id: l.league_id, night: n.date});
  }
  const date = (c: NextCompetition) => (c.kind === "tournament" ? c.date : c.night);
  return [...open, ...nights].sort((a, b) => date(a).localeCompare(date(b))).slice(0, max);
}

// Whether Sljedeća natjecanja has read all it lists, so an empty list says "Nema nadolazećih natjecanja"
// (the user, 21.12.) and not before the rows come in: the league list is in (or didn't load), and the nights of every
// league it lists are in; a league whose nights didn't load counts as read with none (nightsOf has [] for it)
export function nextListSettled(leaguesLoaded: boolean, leagueIds: number[], nightsOf: Record<number, unknown[] | undefined>): boolean {
  return leaguesLoaded && leagueIds.every((id) => nightsOf[id] !== undefined);
}

// Whether Početna reads everything again every 30 s (the tournaments, the leagues' evenings, the player's tables; #85):
// while a competition is played (status 3), or on the day of one of the player's cards (a league's night tonight,
// until 08:00, or a tournament today), so a Kolo published meanwhile turns it to status 3 and brings its table up; on
// other days nothing is read again. today: the calendar day; night: the league night (DECISIONS 104)
export function readsEvery30s(state: Pick<HomeState, "status" | "cards">, today: string, night: string): boolean {
  return state.status === 3 || state.cards.some((c) => (c.kind === "league" ? c.night === night : c.tournament.date === today || c.tournament.date === night));
}

// A league night as Sljedeća natjecanja reads it, from the API's night row: the time and the place it is actually
// played at (`time`, `place`: its own or the league's), not only the night's own overrides (`start_time`,
// `location`), which a night playing at the league's usual time and place doesn't have
export function nightForList(row: Pick<LeagueNightRow, "date" | "time" | "place" | "start_time" | "location" | "rounds">): {date: string; time: string | null; place: boolean; played: boolean} {
  return {date: row.date, time: row.time, place: row.place != null, played: row.rounds > 0};
}
