import {isDbId} from "@/app/_lib/helpers/query/dbId";

// GET /api/rounds' query string → its Prisma where clause (#97); the route adds PUBLISHED_ROUND. Open to every
// logged-in player, so it answers only a call narrowed to a night (round_date), a league or a team, and never more
// than MAX_ROUNDS rounds unless it is one night's tables. A parameter that isn't a date or an id is a 400, not a
// server error. Framework free.

export const MAX_ROUNDS = 500;
export const ROUNDS_FILTER_REQUIRED = "Kola se traže za večer, ligu ili ekipu.";
export const ROUNDS_BAD_PARAMETER = "Neispravan upit za kola.";

export type RoundsQuery =
  | {error: string}
  // withScores: a night's tables also carry their matches' scores; take: the cap, none for one night
  | {where: Record<string, unknown>; withScores: boolean; take?: number};

// a whole positive number written as digits only ("3abc" and "1.5" aren't ids)
function id(value: string | null): number | null | undefined {
  if (value === null) return undefined;
  if (!/^\d+$/.test(value)) return null;
  const n = Number(value);
  return isDbId(n) ? n : null;
}

export function roundsQuery(params: URLSearchParams): RoundsQuery {
  const roundDate = params.get("round_date");
  // open = the round isn't finished; active = one of its matches is being played right now
  const open = params.get("open");
  const active = params.get("active");
  const roundNumber = id(params.get("round_number"));
  const teamId = id(params.get("team_id"));
  const leagueId = id(params.get("league_id"));

  if (!roundDate && teamId === undefined && leagueId === undefined) return {error: ROUNDS_FILTER_REQUIRED};
  if (roundNumber === null || teamId === null || leagueId === null) return {error: ROUNDS_BAD_PARAMETER};

  const where: Record<string, unknown> = {};
  if (roundDate) {
    const date = new Date(roundDate);
    if (Number.isNaN(date.getTime())) return {error: ROUNDS_BAD_PARAMETER};
    where.round_date = {equals: new Date(date.toISOString().split("T")[0])};
  }
  if (open !== null) where.open = open === "true";
  if (active !== null) where.active = active === "true";
  if (roundNumber !== undefined) where.round_number = roundNumber;
  if (teamId !== undefined) where.OR = [{team1_id: teamId}, {team2_id: teamId}];
  if (leagueId !== undefined) where.leagueRounds = {some: {league_id: leagueId}};

  // a team's tables in one league (Moje partije, DECISIONS 176) carry their scores too, for each table's difference
  return roundDate ? {where, withScores: true} : {where, withScores: teamId !== undefined && leagueId !== undefined, take: MAX_ROUNDS};
}
