// What Trešeta blok's screens show from their data (canvas "Belatronika — navigacija", page Bela blok): the serija rows'
// lines, the navy card's pick, the initials of a side, Povijest's months and the saying of the day. Pure.

import {LEAGUE_TIME_ZONE} from "@/app/_lib/dates";
import type {Side} from "@/app/_lib/game/scoring";
import type {Pair} from "./rules";

// "41 · sa zvanjima", "31 · bez zvanja" (BlokDvoboji, BlokNova; Treseta's targets and its serija without zvanja, Bela:
// "1001 · sa zvanjima", "701 · samo Bela"), and "· na prolaz" after it when the serija plays so (Treseta's Kraj partije;
// "s ovim dosta", the usual, says nothing, as a tournament's chips)
export function settingsLabel(target: number, declarations: boolean, matchEnd?: string): string {
  return `${target} · ${declarations ? "sa zvanjima" : "bez zvanja"}${matchEnd === "NA_PROLAZ" ? " · na prolaz" : ""}`;
}

const DATE_PARTS = new Intl.DateTimeFormat("en-GB", {timeZone: LEAGUE_TIME_ZONE, year: "numeric", month: "numeric", day: "numeric"});

function zagrebDay(moment: Date): {y: number; m: number; d: number} {
  const parts = Object.fromEntries(DATE_PARTS.formatToParts(moment).map((p) => [p.type, p.value]));
  return {y: Number(parts.year), m: Number(parts.month), d: Number(parts.day)};
}

// "15.11." this year, "27.12.2025." another year (the rows' dates, in Zagreb's day)
export function shortDate(moment: Date, now: Date = new Date()): string {
  const day = zagrebDay(moment);
  const year = zagrebDay(now).y;
  return `${day.d}.${day.m}.${day.y === year ? "" : `${day.y}.`}`;
}

const MONTHS = ["Siječanj", "Veljača", "Ožujak", "Travanj", "Svibanj", "Lipanj", "Srpanj", "Kolovoz", "Rujan", "Listopad", "Studeni", "Prosinac"];

// Povijest's month heading: "Studeni", with the year when it isn't this one ("Prosinac 2025.")
export function monthHeading(moment: Date, now: Date = new Date()): string {
  const day = zagrebDay(moment);
  return day.y === zagrebDay(now).y ? MONTHS[day.m - 1] : `${MONTHS[day.m - 1]} ${day.y}.`;
}

const monthKey = (moment: Date) => {
  const d = zagrebDay(moment);
  return `${d.y}-${d.m}`;
};

// the words a team's initials skip ("Ivan i Marko" is IM, "Asovi iz Dubrave" AD)
const SMALL_WORDS = new Set(["i", "s", "sa", "iz", "u", "na", "od", "do", "za", "&", "+", "-", "·"]);

// A side's two letters in its circle: "Mi" and "Vi" as they are; a team's first letters of its first two words
// ("Kraljevi Trešnjevke" KT), or the first two letters of a one-word name ("Dalmatinci" DA)
export function sideInitials(name: string): string {
  if (name === "Mi" || name === "Vi") return name;
  const words = name.trim().split(/\s+/).filter((w) => w && !SMALL_WORDS.has(w.toLowerCase()));
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  const one = words[0] ?? name.trim();
  return one.slice(0, 2).toUpperCase() || "?";
}

// "Dalmatinci · Zagorci", "Mi · Vi"
export const pairName = (names: Pair<string>) => `${names[0]} · ${names[1]}`;

// The colour of a tally's numbers (BlokDvoboji): the side ahead in its colour, the other in ink; level both in ink
export function tallyLeader(tally: Pair<number>): 0 | 1 | null {
  return tally[0] > tally[1] ? 0 : tally[1] > tally[0] ? 1 : null;
}

// The navy card on Blok's home (answer 43): the unfinished partija with the latest hand, or none
export function latestOpen<R extends {open: {playedAt: string} | null}>(rows: R[]): R | null {
  return rows.reduce<R | null>((best, r) => (r.open && (!best?.open || r.open.playedAt > best.open.playedAt) ? r : best), null);
}

// Serije, newest played first (answer 44)
export function bySeriesPlayed<R extends {lastPlayedAt: string}>(rows: R[]): R[] {
  return [...rows].sort((a, b) => (a.lastPlayedAt < b.lastPlayedAt ? 1 : a.lastPlayedAt > b.lastPlayedAt ? -1 : 0));
}

// Povijest (BlokPovijest): the partije newest first, by month; "Nova serija" under the first partija of a serija
// (the line between it and the older partije, of this serija's pair or any other)
export type HistoryGame = {id: number; seriesId: number; finishedAt: string; first: boolean};
export type HistoryItem<G> = {kind: "month"; label: string} | {kind: "game"; game: G} | {kind: "newSeries"; key: string};

export function historyItems<G extends HistoryGame>(games: G[], now: Date = new Date()): HistoryItem<G>[] {
  const sorted = [...games].sort((a, b) => (a.finishedAt < b.finishedAt ? 1 : a.finishedAt > b.finishedAt ? -1 : b.id - a.id));
  const items: HistoryItem<G>[] = [];
  let month: string | null = null;
  sorted.forEach((g, i) => {
    const at = new Date(g.finishedAt);
    if (monthKey(at) !== month) {
      month = monthKey(at);
      items.push({kind: "month", label: monthHeading(at, now)});
    }
    items.push({kind: "game", game: g});
    // a divider only between partije: none after the very last one of the list
    if (g.first && i < sorted.length - 1) items.push({kind: "newSeries", key: `ns${g.id}`});
  });
  return items;
}

// The day's number in Zagreb (days since 1.1.1970), the saying of the day's clock: a new day starts at midnight
export function zagrebDayNumber(moment: Date): number {
  const d = zagrebDay(moment);
  return Math.floor(Date.UTC(d.y, d.m - 1, d.d) / 86_400_000);
}

// Izreka dana (answer 18): the approved sayings take turns one a day in the order they were approved, and start
// again from the first when all have been shown. Returns the index into that order, or null with none approved.
export function sayingIndex(count: number, moment: Date): number | null {
  if (count <= 0) return null;
  return zagrebDayNumber(moment) % count;
}

// the side a viewer plays on in a team serija: the first of the two teams they are in (1 when in both or neither)
export function viewerSideOf(teamIds: Pair<number | null>, myTeamIds: number[]): Side {
  if (teamIds[0] != null && myTeamIds.includes(teamIds[0])) return 1;
  if (teamIds[1] != null && myTeamIds.includes(teamIds[1])) return 2;
  return 1;
}

// Nastavi seriju (Nova partija's list, the navy card): Mi · Vi's scorepad, a team serija's unfinished partija, or Tko
// igra ovu partiju? for its next partija
export function continueHref(r: {kind: string; id: number; open: {gameId: number} | null}): string {
  if (r.kind === "MI_VI") return "/blok/mi-vi";
  return r.open ? `/blok/partija/${r.open.gameId}` : `/blok/serija/${r.id}`;
}

// A serija's row on Blok's home (DECISIONS 125): its unfinished partija goes on; else the win screen of its last
// finished partija, where the player picks Nova partija or Nova serija; a serija with nothing finished yet goes on as
// Nastavi seriju does
export function seriesHref(r: {kind: string; id: number; open: {gameId: number} | null; lastGameId: number | null}): string {
  if (r.open || r.lastGameId == null) return continueHref(r);
  return r.kind === "MI_VI" ? "/blok/mi-vi/rezultat" : `/blok/partija/${r.lastGameId}`;
}

// Nova serija on the win screen (answer 35): Mi · Vi's settings with this one's target and zvanja (it replaces this
// one), or the same two teams with the viewer's first, straight to the settings
export function newSeriesHref(s: {
  kind: string;
  target: number;
  declarations: boolean;
  matchEnd?: string;
  dealDir?: number;
  viewerSide: number;
  sides: Pair<{teamId: number | null}>;
}): string {
  // Treseta's Kraj partije: a serija na prolaz keeps it (kraj=prolaz; "s ovim dosta" is the default, left out); Tko
  // miješa: a serija dealt ulijevo keeps its direction (udesno is the default, left out)
  const settings = `do=${s.target}&zvanja=${s.declarations ? 1 : 0}${s.matchEnd === "NA_PROLAZ" ? "&kraj=prolaz" : ""}${s.dealDir === -1 ? "&smjer=-1" : ""}`;
  if (s.kind === "MI_VI") return `/blok/mi-vi/nova?${settings}`;
  const [team1, team2] = [s.sides[0].teamId, s.sides[1].teamId];
  const [mine, other] = s.viewerSide === 1 ? [team1, team2] : [team2, team1];
  return `/blok/ekipe?korak=postavke&ekipa1=${mine}&ekipa2=${other}&${settings}`;
}

const MONTHS_OF = ["siječnja", "veljače", "ožujka", "travnja", "svibnja", "lipnja", "srpnja", "kolovoza", "rujna", "listopada", "studenoga", "prosinca"];

// "17. studenoga 2026." (the shared result's "Zadnja igra …", BlokDijeli)
export function longDate(moment: Date): string {
  const d = zagrebDay(moment);
  return `${d.d}. ${MONTHS_OF[d.m - 1]} ${d.y}.`;
}

// The stats' colours (BlokKraj): the bigger number in its side's colour, the smaller grey; equal both plain
export function statLead(pair: Pair<number>): 0 | 1 | null {
  return pair[0] > pair[1] ? 0 : pair[1] > pair[0] ? 1 : null;
}

// Tko igra ovu partiju?'s suggestion (canvas BlokPoziv, note c4): each team's two players of the serija's last partija
// while both are still in it; else the team's first two, the viewer first on their own side, then the founders, then
// by name. The viewer's side is picked first, so a player of both teams is suggested on their own side only and the
// other side takes its next player. rosters: each side's players in the order to offer them (founders first, then by
// name, as orderRoster puts them).
export function suggestLineup(rosters: Pair<number[]>, last: {playerId: number; side: Side}[], viewerId: number, viewerSide: Side): Pair<number[]> {
  const taken = new Set<number>();
  const out: Pair<number[]> = [[], []];
  for (const side of viewerSide === 1 ? ([1, 2] as const) : ([2, 1] as const)) {
    const roster = rosters[side - 1].filter((id) => !taken.has(id));
    const fromLast = last.filter((p) => p.side === side && roster.includes(p.playerId)).map((p) => p.playerId);
    const ordered = side === viewerSide && roster.includes(viewerId) ? [viewerId, ...roster.filter((id) => id !== viewerId)] : roster;
    const picked = fromLast.length === 2 ? fromLast : ordered.slice(0, 2);
    picked.forEach((id) => taken.add(id));
    out[side - 1] = picked;
  }
  return out;
}

// a team's players in the order Tko igra offers them: its founders first, then by name
export function orderRoster<P extends {id: number; name: string}>(players: P[], founders: (number | null)[]): P[] {
  const rank = (id: number) => (founders.indexOf(id) === -1 ? 2 : founders.indexOf(id));
  return [...players].sort((a, b) => rank(a.id) - rank(b.id) || a.name.localeCompare(b.name, "hr"));
}

// The line over Mi · Vi's Kreni when it replaces a Mi · Vi that was played (answer 36), or null
export function miViReplaceNote(old: {series: {games: number; tally: Pair<number>}; hands: unknown[]} | null | undefined): string | null {
  if (!old || (old.series.games === 0 && old.hands.length === 0)) return null;
  return `Kreni počinje novi Mi · Vi od 0 : 0 umjesto ${old.series.tally[0]} : ${old.series.tally[1]}.`;
}

// Ekipe iz aplikacije's opponents (DECISIONS 120): those the player's team has played in Blok first, the latest
// played first, then the others A–Ž (a tie by name)
export function orderOpponents<T extends {id: number; name: string}>(teams: T[], pairs: {a: number; b: number; lastPlayedAt: string}[], mineId: number | null): T[] {
  const played = (t: T) => pairs.find((p) => p.a === mineId && p.b === t.id)?.lastPlayedAt ?? "";
  return [...teams].sort((x, y) => {
    const [px, py] = [played(x), played(y)];
    return px === py ? x.name.localeCompare(y.name, "hr") : px < py ? 1 : -1;
  });
}
