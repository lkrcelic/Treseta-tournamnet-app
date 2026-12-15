// Kolo preko cijelog ekrana for Švicarac + playoff (canvas Format turnira FD7–FD9, note ft-d5; DECISIONS 171): a Swiss
// Kolo's tables in two columns, Glavna and Repasaž; the standings on the right turning every 10 s, Glavna (its drop
// line) then Repasaž (its playoff line), a standings too long for the screen in pages within the same turn; a playoff
// round as the playoff's tree.
import type {KoloTable, KoloView, TournamentStage, TournamentStandingsItem} from "@/app/_interfaces/tournament";
import {isByeTeam} from "@/app/_lib/bye";
import {toStandingsRows, type StandingsRow} from "@/app/_lib/ui/standings";
import {matchWinner} from "@/app/_lib/tournamentStages";
import {gamesLabel, glavnaLine, repasazLine, type StageLineMark} from "./tournamentStageUi";

export type ScreenPool = "glavna" | "repasaz";

// A team plays a Swiss Kolo in Repasaž from the Kolo it paid for (`from`), also once it has left since
const inRepasaz = (stage: Pick<TournamentStage, "teams">, kolo: number, teamId: number) => {
  const x = stage.teams.find((t) => t.team_id === teamId);
  return x?.from != null && x.from <= kolo;
};

// The Kolo's tables in Glavna's column and Repasaž's: a table is Repasaž's when its teams (the bye aside) play in
// Repasaž that Kolo; the table of both (Glavna's last with a Repasaž team, when Glavna is odd) is Glavna's, whichever
// side its teams sit on. null: one column, as a plain Švicarac (no repasaž, a playoff round, or no table in Repasaž
// this Kolo).
export function koloColumns<T extends Pick<KoloTable, "team1_id" | "team2_id" | "playoff">>(
  stage: Pick<TournamentStage, "repechage" | "teams"> | null | undefined,
  kolo: number,
  tables: T[],
): {glavna: T[]; repasaz: T[]} | null {
  if (!stage?.repechage || tables.some((t) => t.playoff)) return null;
  const repasaz = tables.filter((t) => [t.team1_id, t.team2_id].every((id) => id == null || isByeTeam(id) || inRepasaz(stage, kolo, id)));
  if (repasaz.length === 0) return null;
  return {glavna: tables.filter((t) => !repasaz.includes(t)), repasaz};
}

// ---------- the standings turning ----------

export const SCREEN_TURN_MS = 10_000;

// One page of the standings on the screen: which standings, its rows from row `from` (0-based) and its lines (`at`
// counted on the page); page/pages: the page of that standings ("1/2"), 1/1 when it fits
export type ScreenPage = {
  pool: ScreenPool;
  title: "Glavna" | "Repasaž" | "Poredak";
  rows: TournamentStandingsItem[];
  from: number;
  lines: StageLineMark[];
  page: number;
  pages: number;
  // the whole standings' length, for the pill ("Repasaž 22")
  total: number;
};

// The pages the screen turns through (FD7, FD8): Glavna's, then Repasaž's (with a repasaž and teams in it). `fit`:
// the rows the screen's standings card holds; a line takes a row's place. A longer standings is cut into pages as
// equal as they come (22 rows, 20 fit: 11 and 11), and its line goes on the page of the row above it (a line under the
// page's last row stays at the bottom of that page, where its teams' list ends).
export function screenPages(stage: TournamentStage, fit: number): ScreenPage[] {
  const pools: {pool: ScreenPool; title: ScreenPage["title"]; items: TournamentStandingsItem[]; line: StageLineMark | null}[] = [
    {pool: "glavna", title: stage.repechage ? "Glavna" : "Poredak", items: stage.glavna, line: glavnaLine(stage)},
  ];
  if (stage.repechage && stage.repasaz.length > 0) pools.push({pool: "repasaz", title: "Repasaž", items: stage.repasaz, line: repasazLine(stage)});
  return pools.flatMap(({pool, title, items, line}) => {
    const room = Math.max(1, fit - (line ? 1 : 0));
    const pages = Math.max(1, Math.ceil(items.length / room));
    // 25 rows in 3 pages: 9, 8, 8 (the first pages take the rows left over)
    const sizeOf = (i: number) => Math.floor(items.length / pages) + (i < items.length % pages ? 1 : 0);
    return Array.from({length: pages}, (_, i) => {
      const from = Array.from({length: i}, (_, j) => sizeOf(j)).reduce((s, x) => s + x, 0);
      const rows = items.slice(from, from + sizeOf(i));
      const lines = line && line.at - 1 >= from && line.at - 1 < from + rows.length ? [{...line, at: line.at - from}] : [];
      return {pool, title, rows, from, lines, page: i + 1, pages, total: items.length};
    });
  });
}

// A page's rows as the standings card draws them, numbered on from the page before (page 2 of 22 starts at 12)
export function screenPageRows(page: Pick<ScreenPage, "rows" | "from">): StandingsRow[] {
  return toStandingsRows(page.rows).map((r) => ({...r, rank: r.rank + page.from}));
}

// A pill picked at `now`: the turning starts again from that standings' first page, so its 10 s start now (the
// time the turning is counted from)
export function screenPick(pages: Pick<ScreenPage, "pool">[], pool: ScreenPool, now: number): number {
  return now - Math.max(0, pages.findIndex((p) => p.pool === pool)) * SCREEN_TURN_MS;
}

// The page shown `elapsed` ms after the screen opened (or after a pill was picked), and how far its 10 s have gone
// (0–1), for the bar under the pill
export function screenPageAt(pages: number, elapsed: number): {index: number; progress: number} {
  if (pages <= 1) return {index: 0, progress: 0};
  const turns = Math.floor(Math.max(0, elapsed) / SCREEN_TURN_MS);
  return {index: turns % pages, progress: (Math.max(0, elapsed) % SCREEN_TURN_MS) / SCREEN_TURN_MS};
}

// ---------- the playoff's tree (FD9) ----------

export type BracketState = "played" | "live" | "waiting";

// A side of a match: a team (name), or the place it will come from ("Pobjednik stola 2"); wins: its games won (null
// before the match is out); points: the points of the game being played; won: it won the match
export type BracketSide = {team_id: number | null; name: string; known: boolean; wins: number | null; points: number | null; won: boolean};

export type BracketMatch = {slot: number; state: BracketState; top: BracketSide; bottom: BracketSide};

// A round: its name and pill ("1/2 finala", "1/2"), games ("do 2 pobjede"), Odigrano / Uživo / Čeka, its matches top
// to bottom; the final's round also the match for 3rd place (third), with its own games
export type BracketRound = {
  kolo: number;
  name: string;
  pill: string;
  games: string;
  state: BracketState;
  matches: BracketMatch[];
  third: BracketMatch | null;
  third_games: string | null;
};

export const bracketStateLabel: Record<BracketState, string> = {played: "Odigrano", live: "Uživo", waiting: "Čeka"};

const placeholder = (name: string): BracketSide => ({team_id: null, name, known: false, wins: null, points: null, won: false});
const team = (id: number, name: string): BracketSide => ({team_id: id, name, known: true, wins: null, points: null, won: false});

// A published playoff table as a match: its teams, games won and, while a game is played, its points; a free pass
// (no second team) is won by the team that has one
function tableMatch(t: KoloTable, slot: number, bestOf: number): BracketMatch {
  const live = t.open && t.status === "PUBLISHED";
  const game = live ? t.ongoingMatches[0] : undefined;
  const bye = isByeTeam(t.team2_id) ? 2 : isByeTeam(t.team1_id) ? 1 : 0;
  const winner = bye ? (bye === 2 ? 1 : 2) : matchWinner(t.team1_wins, t.team2_wins, bestOf);
  const side = (n: 1 | 2): BracketSide =>
    bye === n
      ? {...placeholder("Slobodan prolaz"), known: true}
      : {
          team_id: n === 1 ? t.team1_id : t.team2_id,
          name: (n === 1 ? t.team1 : t.team2).team_name,
          known: true,
          wins: bye ? null : n === 1 ? t.team1_wins : t.team2_wins,
          points: game ? (n === 1 ? game.player_pair1_score : game.player_pair2_score) : null,
          won: !live && winner === n,
        };
  return {slot, state: live ? "live" : "played", top: side(1), bottom: side(2)};
}

// who of a match went on (won) and who lost, once it is decided
function decided(m: BracketMatch | undefined): {winner: BracketSide; loser: BracketSide} | null {
  if (!m || m.state !== "played") return null;
  if (m.top.won) return {winner: m.top, loser: m.bottom};
  if (m.bottom.won) return {winner: m.bottom, loser: m.top};
  return null;
}

// The tree from the stage's playoff rounds and the Kolos published: a round out shows its tables; a round to come its
// places, each with the team already through ("Slavonci") or where it comes from: "Pobjednik stola 2" when the round
// before is out, else by its pill, "Pobjednik 1/2 · stol 1"; the match for 3rd place "Poraženi 1/2 · stol 1"
export function playoffBracket(stage: Pick<TournamentStage, "kolos">, kolos: Pick<KoloView, "number" | "published" | "tables">[]): BracketRound[] {
  const rounds = stage.kolos.filter((k) => k.playoff);
  const out: BracketRound[] = [];
  rounds.forEach((k, r) => {
    const bestOf = k.best_of ?? 1;
    const slots = 2 ** (rounds.length - 1 - r);
    const last = r === rounds.length - 1;
    const view = kolos.find((x) => x.number === k.number && x.published);
    const tables = view?.tables.filter((t) => t.playoff && t.status === "PUBLISHED") ?? [];
    const prev = out[r - 1];
    const from = (slot: number, kind: "winner" | "loser"): BracketSide => {
      const d = decided(prev?.matches.find((m) => m.slot === slot));
      if (d) return team(d[kind].team_id ?? 0, d[kind].name);
      if (!prev) return placeholder("—");
      const who = kind === "winner" ? "Pobjednik" : "Poraženi";
      return placeholder(prev.state === "waiting" || kind === "loser" ? `${who} ${prev.pill} · stol ${slot}` : `${who} stola ${slot}`);
    };
    const matchAt = (slot: number, kind: "winner" | "loser", best: number): BracketMatch => {
      const t = tables.find((x) => x.playoff!.slot === (kind === "loser" ? 2 : slot));
      if (t) return tableMatch(t, slot, best);
      if (view) return {slot, state: "played", top: placeholder("—"), bottom: placeholder("—")};
      return {slot, state: "waiting", top: from(2 * slot - 1, kind), bottom: from(2 * slot, kind)};
    };
    const matches = Array.from({length: slots}, (_, i) => matchAt(i + 1, "winner", bestOf));
    const thirdBest = k.third_best_of;
    const third = last && thirdBest != null && prev ? {...matchAt(1, "loser", thirdBest), slot: 2} : null;
    const all = [...matches, ...(third ? [third] : [])];
    out.push({
      kolo: k.number,
      name: k.name,
      pill: k.pill,
      games: gamesLabel(bestOf),
      state: !view ? "waiting" : all.some((m) => m.state === "live") ? "live" : "played",
      matches,
      third,
      third_games: thirdBest != null ? gamesLabel(thirdBest) : null,
    });
  });
  return out;
}
