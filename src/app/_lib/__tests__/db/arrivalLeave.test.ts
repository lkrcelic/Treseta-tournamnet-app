import assert from "node:assert/strict";
import {after, before, mock, test} from "node:test";
import {prisma} from "@/app/_lib/prisma";
import {teamArrivalAction} from "@/app/_lib/service/league/arrival";

// Odlazimo in a league before the night's start time: before any Kolo it only takes the confirmation back (as if the
// team never said Tu smo); once a Kolo is out at the team's place, published early, the night has begun and the team
// leaves (left_at, Otišli ste), as in a tournament (the user, 30.11.: "ako je krenulo onda je krenulo"). The clock is
// 19:30 in Zagreb on 29.11.; the night starts at 20:00. Run with `npm run test:db` on a throwaway database.

const tag = `al${Date.now()}`;
const NIGHT = new Date("2026-11-29T00:00:00.000Z");
let leagueId = 0;
const teams: number[] = [];
let player = 0;
const key = () => ({league_id_night_team_id: {league_id: leagueId, night: NIGHT, team_id: teams[0]}});

before(async () => {
  leagueId = (await prisma.league.create({data: {league_name: `${tag} liga`, start_time: "20:00", gathering_time: "19:00", rounds_per_night: 2}})).league_id;
  await prisma.leagueNight.create({data: {league_id: leagueId, night: NIGHT}});
  player = (await prisma.player.create({data: {username: `${tag}p`, email: `${tag}p@example.com`, password_hash: "x", player_role: "PLAYER", first_name: "P", last_name: tag}})).id;
  for (const name of ["A", "B"]) {
    const team = await prisma.team.create({data: {team_name: `${tag} ${name}`, ...(name === "A" && {teamPlayers: {create: {player_id: player}}})}});
    teams.push(team.team_id);
    await prisma.leagueTeam.create({data: {league_id: leagueId, team_id: team.team_id}});
  }
  mock.timers.enable({apis: ["Date"], now: new Date("2026-11-29T18:30:00.000Z")});
});

after(async () => {
  mock.timers.reset();
  await prisma.round.deleteMany({where: {leagueRounds: {some: {league_id: leagueId}}}});
  await prisma.leagueArrival.deleteMany({where: {league_id: leagueId}});
  await prisma.league.delete({where: {league_id: leagueId}});
  await prisma.teamPlayer.deleteMany({where: {team_id: {in: teams}}});
  await prisma.team.deleteMany({where: {team_id: {in: teams}}});
  await prisma.player.deleteMany({where: {id: player}});
  await prisma.$disconnect();
});

test("Odlazimo before the start: no Kolo yet takes the confirmation back; a Kolo published early makes it a leave (Otišli ste)", async () => {
  const viewer = {id: player, player_role: "PLAYER"};
  await teamArrivalAction(leagueId, teams[0], viewer, "confirm");
  assert.ok(await prisma.leagueArrival.findUnique({where: key()}), "Tu smo saved");
  await teamArrivalAction(leagueId, teams[0], viewer, "leave");
  assert.equal(await prisma.leagueArrival.findUnique({where: key()}), null, "before any Kolo the confirmation is taken back");

  await teamArrivalAction(leagueId, teams[0], viewer, "confirm");
  await prisma.round.create({
    data: {team1_id: teams[0], team2_id: teams[1], team1_wins: 0, team2_wins: 0, open: true, round_number: 1, table_number: 1, round_date: NIGHT, status: "PUBLISHED", published_at: new Date(), leagueRounds: {create: {league_id: leagueId}}},
  });
  await teamArrivalAction(leagueId, teams[0], viewer, "leave");
  const row = await prisma.leagueArrival.findUnique({where: key()});
  assert.ok(row, "the team's arrival stays");
  assert.notEqual(row!.left_at, null, "it has left");
});
