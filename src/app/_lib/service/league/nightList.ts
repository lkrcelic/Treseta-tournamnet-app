import {Prisma} from "@prisma/client";
import {prisma} from "@/app/_lib/prisma";
import {BYE_TEAM_ID, isByeTeam} from "@/app/_lib/bye";
import {NightList, nightListKey, notOnListRefusal, onNightList, ONE_PLACE_ERROR, TOO_FEW_ERROR} from "@/app/_lib/nightList";
import {NightSelectionChange, NightSelectionView} from "@/app/_interfaces/league";
import {InvalidResultError} from "@/app/_lib/validation/validateResult";
import {getLeagueStandings} from "@/app/_lib/service/league/getStandings";

// Ekipe večeri (DECISIONS 147): the nights of a league that only the teams on their list play (_lib/nightList.ts has the
// rules). Datumi · Uredi večer sets a night's list, Novo kolo adds or takes off one team (service/league/arrival.ts);
// Raspored, Početna, Tu smo, Novo kolo, Objavi and Burza read it here.

type Db = Prisma.TransactionClient | typeof prisma;

const isoDate = (d: Date) => d.toISOString().slice(0, 10);
const nightValue = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

// The lists of these leagues' nights for selected teams only, keyed nightListKey ("league|YYYY-MM-DD"): one night
// (night), the nights from a date on (from), or all of them. A night every team plays isn't in it. played: the teams
// at the night's published tables.
export async function nightListsOf(leagueIds: number[], {night, from}: {night?: string; from?: string} = {}, db: Db = prisma): Promise<Map<string, NonNullable<NightList>>> {
  const out = new Map<string, NonNullable<NightList>>();
  if (leagueIds.length === 0) return out;
  const rows = await db.leagueNight.findMany({
    where: {league_id: {in: leagueIds}, selected_only: true, ...(night ? {night: nightValue(night)} : from ? {night: {gte: nightValue(from)}} : {})},
    select: {league_id: true, night: true, selected: {select: {team_id: true}}},
  });
  if (rows.length === 0) return out;
  const tables = await db.leagueRound.findMany({
    where: {OR: rows.map((r) => ({league_id: r.league_id, round: {round_date: r.night, status: "PUBLISHED" as const}}))},
    select: {league_id: true, round: {select: {round_date: true, team1_id: true, team2_id: true}}},
  });
  for (const r of rows) {
    const key = nightListKey(r.league_id, isoDate(r.night));
    const played = new Set(
      tables
        .filter((t) => t.league_id === r.league_id && t.round.round_date != null && isoDate(t.round.round_date) === isoDate(r.night))
        .flatMap((t) => [t.round.team1_id, t.round.team2_id])
        .filter((id) => id !== BYE_TEAM_ID)
    );
    out.set(key, {listed: new Set(r.selected.map((s) => s.team_id)), played});
  }
  return out;
}

// Of these teams, the ones off the league's list that night (none on a night every team plays); the bye is no team
export async function offNightList(leagueId: number, night: string, teamIds: number[], db: Db = prisma): Promise<number[]> {
  const ids = Array.from(new Set(teamIds.filter((id) => !isByeTeam(id))));
  if (ids.length === 0) return [];
  const list = (await nightListsOf([leagueId], {night}, db)).get(nightListKey(leagueId, night));
  return ids.filter((id) => !onNightList(list, id));
}

// Tu smo, Potvrdi dolazak and Novo kolo refuse teams off the night's list, naming them
export async function assertOnNightList(leagueId: number, night: string, teamIds: number[], db: Db = prisma): Promise<void> {
  const off = await offNightList(leagueId, night, teamIds, db);
  if (off.length === 0) return;
  const names = await db.team.findMany({where: {team_id: {in: off}}, select: {team_name: true}});
  throw new InvalidResultError(notOnListRefusal(names.map((t) => t.team_name)));
}

// Datumi · Uredi večer · Tko igra ovu večer: the night's way (every team, or the list), its list and the league's teams
// in Ukupni poredak's order (Odaberi prvih N takes the first of them), each with whether it is active (and no ban:
// Treseta's league has none);
// after: the last night played, which the order counts up to (null: none yet). null: the league has no such night.
export async function nightSelection(leagueId: number, date: string, db: Db = prisma): Promise<NightSelectionView | null> {
  const row = await db.leagueNight.findUnique({
    where: {league_id_night: {league_id: leagueId, night: nightValue(date)}},
    select: {selected_only: true, selected_count: true, selected: {select: {team_id: true}}},
  });
  if (!row) return null;
  const [standings, teams, last] = await Promise.all([
    getLeagueStandings(leagueId),
    db.leagueTeam.findMany({where: {league_id: leagueId, team_id: {not: BYE_TEAM_ID}}, select: {team_id: true, active: true}}),
    db.round.findFirst({
      where: {status: "PUBLISHED", round_date: {not: null}, leagueRounds: {some: {league_id: leagueId}}},
      orderBy: {round_date: "desc"},
      select: {round_date: true},
    }),
  ]);
  const active = new Map(teams.map((t) => [t.team_id, t.active]));
  const inLeague = standings.filter((s) => active.has(s.team_id));
  return {
    selected_only: row.selected_only,
    selected_count: row.selected_count,
    // a team taken out of the league isn't on it any more
    team_ids: row.selected.map((s) => s.team_id).filter((id) => active.has(id)),
    teams: inLeague.map((s, i) => ({team_id: s.team_id, name: s.team.team_name, rank: i + 1, ban: null, active: active.get(s.team_id) ?? true})),
    after: last?.round_date ? isoDate(last.round_date) : null,
  };
}

// Uredi večer's Spremi, inside its transaction: Samo odabrane with the list sent (or the one kept), or Sve ekipe lige,
// which keeps the list for the next time. second: the night's second place as it is saved (a night for selected teams
// is played at one place). A list of fewer than two teams, or with a team from outside the league, is refused.
export async function saveNightSelection(tx: Prisma.TransactionClient, leagueId: number, night: Date, change: NightSelectionChange, second: number | null): Promise<void> {
  const where = {league_id_night: {league_id: leagueId, night}};
  if (!change.selected_only) {
    await tx.leagueNight.update({where, data: {selected_only: false}});
    return;
  }
  if (second != null) throw new InvalidResultError(ONE_PLACE_ERROR);
  if (change.team_ids !== undefined) {
    const ids = Array.from(new Set(change.team_ids));
    if (ids.length < 2) throw new InvalidResultError(TOO_FEW_ERROR);
    const inLeague = await tx.leagueTeam.count({where: {league_id: leagueId, team_id: {in: ids}}});
    if (inLeague !== ids.length) throw new InvalidResultError("Sve ekipe moraju biti iz ove lige.");
    await tx.leagueNightSelected.deleteMany({where: {league_id: leagueId, night, team_id: {notIn: ids}}});
    await tx.leagueNightSelected.createMany({data: ids.map((team_id) => ({league_id: leagueId, night, team_id})), skipDuplicates: true});
  } else if ((await tx.leagueNightSelected.count({where: {league_id: leagueId, night}})) < 2) {
    throw new InvalidResultError(TOO_FEW_ERROR);
  }
  await tx.leagueNight.update({
    where,
    data: {selected_only: true, ...(change.selected_count === undefined ? {} : {selected_count: change.selected_count})},
  });
}
