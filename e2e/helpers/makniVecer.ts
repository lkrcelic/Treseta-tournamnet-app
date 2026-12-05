// Makni večer (#113): a league of the test's own, made in the database and removed after it, so no seeded scenario
// changes: three teams without players, a night in two weeks that two of them said Tu smo for (a third said it and
// left with Odlazimo, so it doesn't count) and an empty night a week later.
import type {Db} from "./db";

const iso = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
// " 19. 12." as nightLabel and nightLabelLong write a date after the weekday, for a name pattern (the space keeps
// "9. 12." from matching "19. 12.")
export const dayMonth = (date: string) => ` ${Number(date.slice(8, 10))}\\. ${Number(date.slice(5, 7))}\\.`;

export async function nightsLeague(db: Db, tag: string) {
  const league = await db.league.create({data: {league_name: `E2E · Makni večer ${tag}`, rounds_per_night: 2}});
  const teams = await Promise.all(["A", "B", "C"].map((n) => db.team.create({data: {team_name: `E2E MV ${tag} ${n}`}})));
  const withArrivals = iso(14);
  const empty = iso(21);
  const night = (d: string) => new Date(`${d}T00:00:00.000Z`);
  await db.leagueNight.createMany({data: [withArrivals, empty].map((d) => ({league_id: league.league_id, night: night(d)}))});
  await db.leagueArrival.createMany({
    data: [
      {league_id: league.league_id, night: night(withArrivals), team_id: teams[0].team_id},
      {league_id: league.league_id, night: night(withArrivals), team_id: teams[1].team_id, by_admin: true},
      {league_id: league.league_id, night: night(withArrivals), team_id: teams[2].team_id, left_at: new Date()},
    ],
  });
  const dates = async () => (await db.leagueNight.findMany({where: {league_id: league.league_id}, orderBy: {night: "asc"}})).map((n) => n.night.toISOString().slice(0, 10));
  const remove = async () => {
    await db.league.deleteMany({where: {league_id: league.league_id}});
    await db.team.deleteMany({where: {team_id: {in: teams.map((t) => t.team_id)}}});
  };
  return {id: league.league_id, withArrivals, empty, dates, remove};
}
