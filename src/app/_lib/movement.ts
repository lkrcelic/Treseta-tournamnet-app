// Ukupni poredak's +/−: how many places a team gained or lost since the league's previous night. The server works it
// out with the standings (service/league/getStandings.ts). Framework free so it can be unit tested.
import {BYE_TEAM_ID} from "@/app/_lib/bye";
import {LeagueRow, LeagueTable, leaguePoints, rankLeague} from "@/app/_lib/leagueOrder";

// A team's season numbers, as a TeamScore row holds them
export type TeamTotals = LeagueRow;

// Whether the +/− is shown, and from which night: the league's nights with (published) rounds, in date order, give the
// last one played and the one before it. Not on the league's first night (nothing to compare with) nor once the league
// is over (ended: service/league/ended.ts, its last night is over, DECISIONS 104). Dates are YYYY-MM-DD.
export function movementShown(nights: string[], ended: boolean): {show: boolean; since: string | null} {
  const since = nights.length >= 2 ? nights[nights.length - 2] : null;
  if (since == null || ended) return {show: false, since: null};
  return {show: true, since};
}

// Each team's change: its place after the previous night minus its place now, so a positive number is a team that
// went up. `current` is the table now, in its order; `before` holds the numbers after the previous night, and
// tablesBefore the tables played by then, for the head-to-head of the teams level then (the league's order,
// leagueOrder.ts). Both tables rank the same teams (the league's teams now, the ones without a round counted as 0), so
// a team that joined later doesn't move the others. A team that hadn't played by the previous night wasn't in that
// table: no change (null).
export function rankMovement(
  current: TeamTotals[],
  before: ReadonlyMap<number, Omit<TeamTotals, "team_id" | "name">>,
  tablesBefore: LeagueTable[] = []
): Map<number, number | null> {
  const then = rankLeague(
    current.map((t) => ({team_id: t.team_id, name: t.name, score: 0, point_difference: 0, rounds_played: 0, ...before.get(t.team_id)})),
    (t) => t,
    tablesBefore
  );
  const placeThen = new Map(then.map((t, i) => [t.team_id, i + 1]));
  return new Map(
    current.map((t, i) => {
      const played = (before.get(t.team_id)?.rounds_played ?? 0) > 0;
      return [t.team_id, played ? placeThen.get(t.team_id)! - (i + 1) : null];
    })
  );
}

// A team's season record after a night: its numbers (TeamTotals) and the tables it won, drew and lost, as TeamScore
// counts them (update_team_score: a table is won when the team won more of its matches)
export type TeamRecord = Omit<TeamTotals, "team_id" | "name"> & {wins: number; draws: number; losses: number};

type DatedTable = LeagueTable & {round_date: string | null};

const played = (t: DatedTable, night: string) => t.round_date == null || t.round_date <= night;

// The season record of each team after a night (YYYY-MM-DD), from the league's closed tables (leagueTables): its
// tables played on or before it (a table without a date counts as earlier, as in TeamScore). The bye gets no row.
export function recordsUntil(tables: DatedTable[], night: string): Map<number, TeamRecord> {
  const records = new Map<number, TeamRecord>();
  const add = (team_id: number, won: number, lost: number, diff: number) => {
    if (team_id === BYE_TEAM_ID) return;
    const t = records.get(team_id) ?? {rounds_played: 0, score: 0, point_difference: 0, wins: 0, draws: 0, losses: 0};
    records.set(team_id, {
      rounds_played: t.rounds_played + 1,
      score: t.score + leaguePoints(won, lost),
      point_difference: t.point_difference + diff,
      wins: t.wins + (won > lost ? 1 : 0),
      draws: t.draws + (won === lost ? 1 : 0),
      losses: t.losses + (won < lost ? 1 : 0),
    });
  };
  for (const t of tables) {
    if (!played(t, night)) continue;
    add(t.team1_id, t.team1_wins, t.team2_wins, t.diff);
    add(t.team2_id, t.team2_wins, t.team1_wins, -t.diff);
  }
  return records;
}

// The season table as it was after a night (YYYY-MM-DD): recordsUntil's points, difference and tables played. The
// same numbers as standingsUntil's SQL and TeamScore (db/standings.test.ts), without reading the season a second time
// (#98).
export function totalsUntil(tables: DatedTable[], night: string): Map<number, Omit<TeamTotals, "team_id" | "name">> {
  return new Map(Array.from(recordsUntil(tables, night), ([team_id, {rounds_played, score, point_difference}]) => [team_id, {rounds_played, score, point_difference}]));
}

// Ukupni poredak as it was after an earlier night of the league (Dnevni poredak's first tab, on that night): the
// league's teams (each with its name; the ones without a table by then with zeros) with their records by then, in the
// league's order with the head-to-head of the tables played by then, and the +/− since the league's night before it
// (none on its first night). nights: the league's nights in date order.
export function seasonAfterNight<R extends {team_id: number; team: {team_name: string}}>(
  teams: R[],
  tables: DatedTable[],
  nights: string[],
  night: string
): {rows: (R & TeamRecord & {movement: number | null})[]; show: boolean; since: string | null} {
  const records = recordsUntil(tables, night);
  const zero: TeamRecord = {rounds_played: 0, score: 0, point_difference: 0, wins: 0, draws: 0, losses: 0};
  const numbers = (r: R & TeamRecord): TeamTotals => ({team_id: r.team_id, name: r.team.team_name, score: r.score, point_difference: r.point_difference, rounds_played: r.rounds_played});
  const ranked = rankLeague(
    teams.map((t) => ({...t, ...zero, ...records.get(t.team_id)})),
    numbers,
    tables.filter((t) => played(t, night))
  );
  // the league was still on then: the +/− from its night before (movementShown), as Ukupni poredak showed it that night
  const {show, since} = movementShown(nights.filter((n) => n <= night), false);
  if (!show || since == null) return {rows: ranked.map((r) => ({...r, movement: null})), show: false, since: null};
  const movement = rankMovement(ranked.map(numbers), totalsUntil(tables, since), tables.filter((t) => played(t, since)));
  return {rows: ranked.map((r) => ({...r, movement: movement.get(r.team_id) ?? null})), show: true, since};
}
