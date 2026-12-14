// Ekipe večeri (DECISIONS 147): a league of the test's own for a night only the teams on its list play, made in the
// database and removed after it, so no seeded scenario changes. Tonight's night (with a time and a place, so Natjecanja
// lists it, and Okupljanje at 00:00) and next week's; three teams, each with a player of its own who logs in with the
// seeded player's password.
import type {Db} from "./db";

// the league night now (until 08:00 it is the night before), and whether 08:00 is about to start another one
export function leagueNightNow() {
  const parts = new Intl.DateTimeFormat("en-CA", {timeZone: "Europe/Zagreb", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23"}).formatToParts(new Date());
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  const minute = Number(part("hour")) * 60 + Number(part("minute"));
  const day = `${part("year")}-${part("month")}-${part("day")}`;
  const night = minute < 8 * 60 ? new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10) : day;
  return {night, nearEight: minute >= 8 * 60 - 2 && minute < 8 * 60};
}

export async function selectedLeague(db: Db, seededPlayerId: number) {
  const tag = `ev${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
  const {password_hash} = await db.player.findUniqueOrThrow({where: {id: seededPlayerId}, select: {password_hash: true}});
  const place = await db.location.create({data: {name: `E2E EV ${tag} Kartaš`}});
  const league = await db.league.create({data: {league_name: `E2E · Ekipe večeri ${tag}`, rounds_per_night: 2, start_time: "19:00", location_id: place.location_id}});
  const tonight = leagueNightNow().night;
  const nextWeek = new Date(Date.parse(`${tonight}T00:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10);
  const night = (d: string) => new Date(`${d}T00:00:00.000Z`);
  // tonight's Okupljanje at 00:00, so its Novo kolo is open at any hour (it opens with the Okupljanje: DECISIONS 153)
  await db.leagueNight.createMany({data: [tonight, nextWeek].map((d) => ({league_id: league.league_id, night: night(d), ...(d === tonight && {gathering_time: "00:00"})}))});
  const made = [];
  for (const name of ["Adut", "Bura", "Kvarta"]) {
    const player = await db.player.create({
      data: {
        username: `${tag}_${name.toLowerCase()}`,
        email: `${tag}_${name.toLowerCase()}@e2e.test`,
        password_hash,
        player_role: "PLAYER",
        first_name: name,
        last_name: `Večerić ${tag}`,
        birth_date: new Date("1990-01-01"),
        smoker_answered: true,
      },
      select: {id: true, username: true},
    });
    const team = await db.team.create({data: {team_name: `E2E EV ${tag} ${name}`, teamPlayers: {create: [{player_id: player.id}]}}});
    await db.leagueTeam.create({data: {league_id: league.league_id, team_id: team.team_id}});
    made.push({id: team.team_id, name: team.team_name, player});
  }
  const [adut, bura, kvarta] = made;
  const remove = async () => {
    await db.league.deleteMany({where: {league_id: league.league_id}});
    await db.team.deleteMany({where: {team_id: {in: made.map((t) => t.id)}}});
    await db.player.deleteMany({where: {id: {in: made.map((t) => t.player.id)}}});
    await db.location.deleteMany({where: {location_id: place.location_id}});
  };
  return {id: league.league_id, name: league.league_name, tonight, nextWeek, adut, bura, kvarta, remove};
}

// The Monday before the finale (DECISIONS 153): the league doesn't play tonight (tonight's night goes) and next week's
// night is for Adut and Bura only, from Okupljanje 18:30 (half an hour before the league's 19:00)
export async function nextWeekOnly(db: Db, league: Awaited<ReturnType<typeof selectedLeague>>) {
  const night = (d: string) => new Date(`${d}T00:00:00.000Z`);
  await db.leagueNight.delete({where: {league_id_night: {league_id: league.id, night: night(league.tonight)}}});
  await db.leagueNight.update({where: {league_id_night: {league_id: league.id, night: night(league.nextWeek)}}, data: {selected_only: true, selected_count: 2}});
  await db.leagueNightSelected.createMany({data: [league.adut.id, league.bura.id].map((team_id) => ({league_id: league.id, night: night(league.nextWeek), team_id}))});
}
