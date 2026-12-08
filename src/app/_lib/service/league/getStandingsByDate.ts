import {prisma} from "@/app/_lib/prisma";
import {LeagueRow, needsHeadToHead, rankLeague} from "@/app/_lib/leagueOrder";
import {leagueTables} from "@/app/_lib/service/league/getStandings";
import {nightValue} from "@/app/_lib/service/league/nights";
import {Slot} from "@/app/_lib/locations";

// A team's line of a night's table, as get_league_standings_by_date gives it (its counts are NUMERIC)
export type DailyRow = {team_id: number; rounds_played: unknown; score: unknown; point_difference: unknown; wins?: unknown; draws?: unknown; losses?: unknown; team: {team_name: string}};

const numbersOf = (r: DailyRow): LeagueRow => ({
  team_id: Number(r.team_id),
  name: r.team.team_name,
  score: Number(r.score),
  point_difference: Number(r.point_difference),
  rounds_played: Number(r.rounds_played),
});

// Dnevni poredak: a night's table in the league's order (leagueOrder.ts, DECISIONS #74): points, difference, the
// head-to-head of the teams still level counted from that night's tables, then the name (Croatian alphabet, as Ukupni
// poredak). The name keeps the order still early in the night, when every team is 0 / 0, so places don't change on
// every load and poll. A team that has come (Tu smo, or the admin's switch) and not left is in it from then on with
// zeros, so before the first round the players see they are on the night's list. slot: one place of a two-place night
// (LOCATIONS_PLAN.md, decision 17): its tables only and the teams that came to it, ranked from 1.
export async function getLeagueStandingsByDate(league_id: number, round_date: string, slot: Slot | null = null): Promise<DailyRow[]> {
  // round_date is YYYY-MM-DD; parsed as UTC midnight, so toISOString keeps the same day
  const night = new Date(round_date).toISOString().split("T")[0];

  const rows = await prisma.$queryRaw<DailyRow[]>`
      SELECT standings.*,
             json_build_object('team_name', t.team_name) AS team
      FROM get_league_standings_by_date(${league_id}, ${night}::DATE, ${slot}::SMALLINT) standings
               JOIN "Team" t ON standings.team_id = t.team_id
  `;
  const arrived = await prisma.leagueArrival.findMany({
    // at one place: the teams Podjela put there
    where: {league_id, night: nightValue(night), left_at: null, ...(slot != null && {team: {nightPlaces: {some: {league_id, night: nightValue(night), slot}}}})},
    select: {team_id: true, team: {select: {team_name: true}}},
  });
  return rankNight(league_id, night, rows, arrived);
}

// Dnevni poredak of many nights at once, each the whole night (both places of a two-place night), by
// "league|YYYY-MM-DD": one read of their tables and one of who came, for all of them (Natjecanja · Završeno's places)
export async function getLeagueStandingsOfNights(nights: {league_id: number; night: string}[]): Promise<Map<string, DailyRow[]>> {
  const out = new Map<string, DailyRow[]>();
  if (nights.length === 0) return out;
  const rows = await prisma.$queryRaw<(DailyRow & {q_league: unknown; q_night: Date})[]>`
      SELECT q.q_league, q.q_night, standings.*,
             json_build_object('team_name', t.team_name) AS team
      FROM unnest(${nights.map((n) => n.league_id)}::BIGINT[], ${nights.map((n) => n.night)}::DATE[]) AS q(q_league, q_night)
               CROSS JOIN LATERAL get_league_standings_by_date(q.q_league, q.q_night, NULL::SMALLINT) standings
               JOIN "Team" t ON standings.team_id = t.team_id
  `;
  const arrived = await prisma.leagueArrival.findMany({
    where: {left_at: null, OR: nights.map((n) => ({league_id: n.league_id, night: nightValue(n.night)}))},
    select: {league_id: true, night: true, team_id: true, team: {select: {team_name: true}}},
  });
  const day = (d: Date) => d.toISOString().slice(0, 10);
  for (const n of nights) {
    // the night's lines, without the two columns that said which night they are of
    const own: DailyRow[] = rows
      .filter((r) => Number(r.q_league) === n.league_id && day(r.q_night) === n.night)
      .map((r) => {
        const line: Partial<typeof r> = {...r};
        delete line.q_league;
        delete line.q_night;
        return line as DailyRow;
      });
    const came = arrived.filter((a) => a.league_id === n.league_id && day(a.night) === n.night);
    out.set(`${n.league_id}|${n.night}`, await rankNight(n.league_id, n.night, own, came));
  }
  return out;
}

// What both reads do with a night's lines: a team that came and hasn't played yet joins with zeros, then the league's
// order (the night's tables only when two teams that have played are level)
async function rankNight(league_id: number, night: string, rows: DailyRow[], arrived: {team_id: number; team: {team_name: string}}[]): Promise<DailyRow[]> {
  const listed = new Set(rows.map((r) => Number(r.team_id)));
  for (const a of arrived) {
    if (listed.has(a.team_id)) continue;
    rows.push({team_id: a.team_id, rounds_played: 0, wins: 0, draws: 0, losses: 0, active_round_count: 0, score: 0, point_difference: 0, team: {team_name: a.team.team_name}} as DailyRow);
  }
  const tables = needsHeadToHead(rows.map(numbersOf)) ? await leagueTables(league_id, night) : [];
  return rankLeague(rows, numbersOf, tables);
}
