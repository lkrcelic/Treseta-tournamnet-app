import {DraftRound} from "@/app/_interfaces/round";
import {isByeTeam, teamLabel} from "@/app/_lib/bye";
import {Conference, ConferenceOf} from "@/app/_lib/conferences";
import {formatChange} from "./ratings";
import {matchesQuery} from "./text";

// One table (round) of a round number on a given night, flattened for display
export type TableRow = {
  id: number;
  table: number;
  teamA: string;
  teamB: string;
  teamAId: number;
  teamBId: number;
  winsA: number;
  winsB: number;
  live: boolean;
  // the round is closed (both matches played)
  done: boolean;
  // current match points while live, e.g. 724 and 588
  pointsA: number | null;
  pointsB: number | null;
  // each team's point difference over the round's matches once it is closed, e.g. 286 and -286 (null: still being
  // played, or the bye)
  diffA: number | null;
  diffB: number | null;
  mine: boolean;
  // something was played at the table (a match running or finished)
  started: boolean;
  // one side is the bye: settled 2:0 when created, nothing to play
  bye: boolean;
  // the teams' conferences (their dots): undefined when the league has none, null when a team has none (the bye)
  conferenceA?: Conference | null;
  conferenceB?: Conference | null;
  // smoking is allowed at the table
  smoking: boolean;
  // a tournament table that ended without being played (Preskočen, Nedolazak, Dodijeljena pobjeda): its state's word,
  // in place of Završeno; null for every other table
  mark?: string | null;
  // the teams' photos for the avatars of a published round (null: the team's letter); absent where the rows don't come
  // from the night's published rounds (Skica), which show no avatars
  photoA?: string | null;
  photoB?: string | null;
  // a playoff table of Švicarac + playoff (DECISIONS 168): its wins are its games won, and once over it shows no
  // difference (FD3)
  games?: boolean;
  // a playoff Kolo with two kinds of tables (Finale and Za 3. mjesto, FP5): the table's name and games, "Finale · do 3
  // pobjede"
  match?: string;
};

export type TableFilter = "all" | "live" | "done";

// the API's round shape (fields are optional in the inferred zod types)
type RoundLike = {
  id?: number;
  table_number?: number | null;
  smoking_table?: boolean | null;
  team1_id?: number;
  team2_id?: number;
  team1?: {team_name?: string; photo_url?: string | null} | null;
  team2?: {team_name?: string; photo_url?: string | null} | null;
  team1_wins?: number;
  team2_wins?: number;
  active?: boolean;
  open?: boolean;
  ongoingMatches?: {player_pair1_score?: number; player_pair2_score?: number}[] | null;
  matches?: {player_pair1_score?: number; player_pair2_score?: number}[] | null;
  // a tournament table's state (tableState): a table skipped, not come to or out of time says so
  state?: {kind: string; label: string} | null;
  // a playoff table (KoloTable.playoff)
  playoff?: unknown;
};

// not played: skipped, or not come to (a table out of time was played, and keeps Završeno and its difference)
const UNPLAYED = new Set(["skipped", "no_show"]);

// conferenceOf: the league's conferences, for the dots (left out: no dots)
export function toTableRows(rounds: RoundLike[], myTeamNames: string[] = [], conferenceOf?: ConferenceOf): TableRow[] {
  const mine = new Set(myTeamNames);
  // Finale and Za 3. mjesto are two tables of one Kolo: each says which it is
  const names = new Set(rounds.map((r) => playoffOf(r)?.name).filter(Boolean));
  return rounds
    .map((r, i) => {
      const live = !!r.active;
      const om = r.ongoingMatches && r.ongoingMatches.length ? r.ongoingMatches[r.ongoingMatches.length - 1] : null;
      // the bye's side reads "Slobodna runda" (its team row is still called "Bye"), also in the search
      const teamA = teamLabel(r.team1_id, r.team1?.team_name ?? `Ekipa ${r.team1_id}`);
      const teamB = teamLabel(r.team2_id, r.team2?.team_name ?? `Ekipa ${r.team2_id}`);
      const bye = isByeTeam(r.team1_id ?? -1) || isByeTeam(r.team2_id ?? -1);
      const diff = r.open === false && !bye && r.matches ? r.matches.reduce((d, m) => d + (m.player_pair1_score ?? 0) - (m.player_pair2_score ?? 0), 0) : null;
      return {
        id: r.id ?? i,
        table: r.table_number || i + 1,
        teamA,
        teamB,
        teamAId: r.team1_id ?? 0,
        teamBId: r.team2_id ?? 0,
        winsA: r.team1_wins ?? 0,
        winsB: r.team2_wins ?? 0,
        live,
        done: r.open === false,
        pointsA: live && om ? om.player_pair1_score ?? 0 : null,
        pointsB: live && om ? om.player_pair2_score ?? 0 : null,
        // the other side of the same difference (0, not -0, for an even round)
        diffA: diff,
        diffB: diff == null ? null : diff ? -diff : 0,
        mine: mine.has(teamA) || mine.has(teamB),
        started: live || r.open === false || (r.team1_wins ?? 0) + (r.team2_wins ?? 0) > 0 || !!om,
        bye,
        conferenceA: conferenceOf ? conferenceOf(r.team1_id ?? -1) : undefined,
        conferenceB: conferenceOf ? conferenceOf(r.team2_id ?? -1) : undefined,
        smoking: !!r.smoking_table,
        mark: r.state && UNPLAYED.has(r.state.kind) ? r.state.label : null,
        ...(r.playoff != null && {games: true}),
        ...(names.size > 1 && playoffOf(r) && {match: matchLabel(playoffOf(r)!)}),
        ...(r.team1 && "photo_url" in r.team1 && {photoA: r.team1.photo_url ?? null}),
        ...(r.team2 && "photo_url" in r.team2 && {photoB: r.team2.photo_url ?? null}),
      };
    })
    .sort((a, b) => a.table - b.table);
}

const playoffOf = (r: RoundLike) => (r.playoff && typeof r.playoff === "object" ? (r.playoff as {name?: string; best_of?: number}) : null);
const matchLabel = (p: {name?: string; best_of?: number}) => {
  const n = p.best_of ?? 1;
  return `${p.name ?? ""} · ${n <= 1 ? "1 partija" : `do ${Math.floor(n / 2) + 1} pobjede`}`;
};

// A table card's head on the phone (FP4, FP5): "Stol 2", a playoff table being played "Stol 2 · 2. partija", one of
// two kinds of the Kolo's tables "Stol 1 · Finale · do 3 pobjede"
export function tableHeading(t: Pick<TableRow, "table" | "games" | "live" | "winsA" | "winsB" | "match">): string {
  const extra = t.match ?? (t.games && t.live ? `${t.winsA + t.winsB + 1}. partija` : null);
  return extra ? `Stol ${t.table} · ${extra}` : `Stol ${t.table}`;
}

// A round still in Skica as table rows (its Uredi stolove, desktop and phone): nothing is played before a round is
// published; a bye table is settled 2:0 from the start. conferenceOf: the league's conferences, for the dots (left out:
// no dots)
export function draftTableRows(round: DraftRound, conferenceOf?: ConferenceOf): TableRow[] {
  return round.tables.map((t, i) => {
    const bye = isByeTeam(t.team1.id) || isByeTeam(t.team2.id);
    return {
      id: t.id,
      table: t.table ?? i + 1,
      teamA: t.team1.name,
      teamB: t.team2.name,
      teamAId: t.team1.id,
      teamBId: t.team2.id,
      winsA: bye && !isByeTeam(t.team1.id) ? 2 : 0,
      winsB: bye && !isByeTeam(t.team2.id) ? 2 : 0,
      live: false,
      done: bye,
      pointsA: null,
      pointsB: null,
      diffA: null,
      diffB: null,
      mine: false,
      started: false,
      bye,
      conferenceA: conferenceOf ? conferenceOf(t.team1.id) : undefined,
      conferenceB: conferenceOf ? conferenceOf(t.team2.id) : undefined,
      smoking: t.smoking,
    };
  });
}

// The numbers a table card or row shows for both teams: main, big and black, and aside, small and grey. A table being
// played leads with its running partija's points (724 : 588) and puts the partije won aside (1 : 0); every other table
// leads with the partije won, a closed one with each team's point difference aside (+286 : −286).
export type TableFigures = {lead: "points" | "wins"; main: [number, number]; aside: [string, string] | null};

export function tableFigures(t: Pick<TableRow, "live" | "done" | "winsA" | "winsB" | "pointsA" | "pointsB" | "diffA" | "diffB" | "games">): TableFigures {
  if (t.live && t.pointsA != null && t.pointsB != null) return {lead: "points", main: [t.pointsA, t.pointsB], aside: [String(t.winsA), String(t.winsB)]};
  // a playoff table over: its games, no difference (Švicarac + playoff)
  return {lead: "wins", main: [t.winsA, t.winsB], aside: t.done && !t.games && t.diffA != null && t.diffB != null ? [formatChange(t.diffA), formatChange(t.diffB)] : null};
}

// The computer's row of a playoff table (FD3): its games big, and under them "partije" once it is over, or the game
// being played and its points ("2. partija · 312 : 280"). null for every other table.
export function gamesCaption(t: Pick<TableRow, "games" | "live" | "done" | "winsA" | "winsB" | "pointsA" | "pointsB">): string | null {
  if (!t.games) return null;
  if (t.live) return `${t.winsA + t.winsB + 1}. partija${t.pointsA != null && t.pointsB != null ? ` · ${t.pointsA} : ${t.pointsB}` : ""}`;
  return t.done ? "partije" : null;
}

// The computer's table row (DesktopTableRow): its figures, the line under them and what a screen reader hears. A playoff
// table (FD3) has its games big, also while one is played, with gamesCaption under them; every other table as
// tableFigures (the running game's points big), and once closed the teams' difference.
export function desktopTableRow(t: Pick<TableRow, "table" | "smoking" | "teamA" | "teamB" | "winsA" | "winsB" | "live" | "done" | "pointsA" | "pointsB" | "diffA" | "diffB" | "games">): {
  figures: TableFigures;
  caption: string | null;
  label: string;
} {
  const caption = gamesCaption(t);
  const head = `Stol ${t.table}${t.smoking ? ", pušački" : ""}: ${t.teamA} ${t.winsA} : ${t.winsB} ${t.teamB}`;
  if (caption) return {figures: {lead: "wins", main: [t.winsA, t.winsB], aside: null}, caption, label: `${head}, ${t.live ? `uživo, ${caption}` : caption}`};
  const tail = t.live ? `, uživo ${t.pointsA ?? 0} – ${t.pointsB ?? 0}` : t.done && t.diffA != null && t.diffB != null ? `, razlika ${formatChange(t.diffA)} : ${formatChange(t.diffB)}` : "";
  return {figures: tableFigures(t), caption: null, label: head + tail};
}

// Filter by status and by a search on team name or exact table number
export function filterTables(rows: TableRow[], filter: TableFilter, query = ""): TableRow[] {
  const q = query.trim();
  return rows.filter((t) => {
    if (filter === "live" && !t.live) return false;
    if (filter === "done" && !t.done) return false;
    if (!q) return true;
    return String(t.table) === q || matchesQuery(t.teamA, q) || matchesQuery(t.teamB, q);
  });
}

// How many columns the desktop round view uses. With fitRows (how many rows fit the height on screen): one column
// while every table fits, otherwise as few as fit, up to three. Before the height is known: one up to 16 teams, two
// up to 60, three above.
export function tableColumns(tableCount: number, fitRows?: number): number {
  if (fitRows != null && fitRows > 0) return Math.min(3, Math.max(1, Math.ceil(tableCount / fitRows)));
  const teams = tableCount * 2;
  if (teams <= 16) return 1;
  if (teams <= 60) return 2;
  return 3;
}

// Splits rows into `n` columns, filling each column top to bottom
export function splitColumns<T>(rows: T[], n: number): T[][] {
  const cols = Math.max(1, n);
  const height = Math.max(1, Math.ceil(rows.length / cols));
  return Array.from({length: cols}, (_, c) => rows.slice(c * height, (c + 1) * height));
}

// The bye (Slobodna runda, settled from the start) is a table like any other, always and everywhere (DECISIONS 106): it
// has its number, and every "N stolova" counts it, so 25 teams make 13 stolova on Novo kolo, the Skica, Dnevni poredak,
// Večer lige and a tournament's Kola alike.
export function tableCount(rows: {bye: boolean}[]): number {
  return rows.length;
}

// Tables a night's Kolo will have before it is made (Novo kolo): one per two teams, and the bye's for an odd one out
export function tablesFor(teams: number): number {
  return Math.ceil(teams / 2);
}

// "x / N stolova gotovo" of a Kolo: the bye's table too, done from the start
export function koloProgress(rows: {bye: boolean; done: boolean}[]): {tables: number; done: number} {
  return {tables: tableCount(rows), done: rows.filter((r) => r.done).length};
}

// Number of live tables, for the LIVE pill and the "30 stolova · 6 uživo" summary
export function liveCount(rows: {live: boolean}[]): number {
  return rows.filter((r) => r.live).length;
}
