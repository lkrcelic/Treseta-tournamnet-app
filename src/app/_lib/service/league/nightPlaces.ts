import {BYE_TEAM_ID} from "@/app/_lib/bye";
import {leagueNightString} from "@/app/_lib/dates";
import {prisma} from "@/app/_lib/prisma";
import {getLeagueStandingsOfNights} from "@/app/_lib/service/league/getStandingsByDate";
import {tonightOverLeagues} from "@/app/_lib/service/league/nights";
import type {MyNightPlace} from "@/app/_interfaces/burza";
import type {Viewer} from "@/app/_lib/players/privacy";

const isoDate = (d: Date) => d.toISOString().slice(0, 10);

// Natjecanja · Završeno (the user, 29.11.: "for a game I played, its place"): the player's place on every past league
// night they played, as that night's Dnevni poredak ranks their team (the whole night, both places of a night played
// at two places, as the Rezultati row opens it). Who played a table is its lineup (RoundPlayer), or the team's roster
// when it has none (ratedPlayerIds, as the player's Zadnje večeri): a player who left a team keeps its nights, one who
// joined later doesn't get them, a substitute gets the team they sat in for. A night the team came to and didn't play a
// Kolo of isn't one. Tonight's night only once it is played out (tonightOverLeagues: before that it is Uživo's). All
// the nights' tables in one read.
export async function myNightPlaces(viewer: Viewer): Promise<MyNightPlace[]> {
  const tonight = leagueNightString();
  // each past published table the player sat at and finished, with the team they sat in for (as Zadnje večeri: no bye
  // table and no table left open, which never get a lineup, so today's roster would stand in for who played them)
  const sat = await prisma.$queryRaw<{league_id: number; team_id: number; night: Date; tables: bigint}[]>`
      SELECT lr.league_id, side.team_id, r.round_date AS night, COUNT(*) AS tables
      FROM "Round" r
               JOIN "LeagueRound" lr ON lr.round_id = r.id
               CROSS JOIN LATERAL (VALUES (r.team1_id), (r.team2_id)) AS side(team_id)
      WHERE r.status = 'PUBLISHED'
        AND r.open = false
        AND r.team1_id <> ${BYE_TEAM_ID}
        AND r.team2_id <> ${BYE_TEAM_ID}
        AND r.round_date <= ${tonight}::DATE
        AND (r.id IN (SELECT round_id FROM "RoundPlayer" WHERE player_id = ${viewer.id})
          OR r.team1_id IN (SELECT team_id FROM "TeamPlayer" WHERE player_id = ${viewer.id})
          OR r.team2_id IN (SELECT team_id FROM "TeamPlayer" WHERE player_id = ${viewer.id}))
        AND (EXISTS (SELECT 1 FROM "RoundPlayer" rp WHERE rp.round_id = r.id AND rp.team_id = side.team_id AND rp.player_id = ${viewer.id})
          OR (NOT EXISTS (SELECT 1 FROM "RoundPlayer" rp WHERE rp.round_id = r.id AND rp.team_id = side.team_id)
            AND EXISTS (SELECT 1 FROM "TeamPlayer" tp WHERE tp.team_id = side.team_id AND tp.player_id = ${viewer.id})))
      GROUP BY lr.league_id, side.team_id, r.round_date`;

  // one team a night: the one the player sat in for the most tables (then the lower id, so it is always the same)
  const teamOf = new Map<string, {league_id: number; night: string; team_id: number; tables: number}>();
  for (const s of sat) {
    const row = {league_id: Number(s.league_id), night: isoDate(s.night), team_id: Number(s.team_id), tables: Number(s.tables)};
    const key = `${row.league_id}|${row.night}`;
    const had = teamOf.get(key);
    if (!had || row.tables > had.tables || (row.tables === had.tables && row.team_id < had.team_id)) teamOf.set(key, row);
  }

  // tonight's only where the night is played out
  const tonightLeagues = Array.from(new Set(Array.from(teamOf.values()).filter((p) => p.night === tonight).map((p) => p.league_id)));
  const over = await tonightOverLeagues(tonightLeagues, tonight);
  const picked = Array.from(teamOf.values()).filter((p) => p.night < tonight || over.has(p.league_id));
  const tables = await getLeagueStandingsOfNights(picked.map(({league_id, night}) => ({league_id, night})));
  const places: MyNightPlace[] = [];
  for (const p of picked) {
    const table = tables.get(`${p.league_id}|${p.night}`) ?? [];
    const at = table.findIndex((row) => Number(row.team_id) === p.team_id);
    if (at >= 0 && Number(table[at].rounds_played) > 0) places.push({league_id: p.league_id, date: p.night, place: at + 1});
  }
  // newest first
  return places.sort((a, b) => b.date.localeCompare(a.date) || a.league_id - b.league_id);
}
