import assert from "node:assert/strict";
import {after, before, test} from "node:test";
import {prisma} from "@/app/_lib/prisma";
import {MATCH_THRESHOLD} from "@/app/_lib/game/scoring";
import {deleteTeam, teamDeleteBlocker} from "@/app/_lib/service/team/delete";
import {TEAM_DELETE_PLAYED, TEAM_DELETE_SEATED} from "@/app/_interfaces/team";

// Obriši ekipu (#42): a team that is only seated at a table nobody has played yet (a Skica, or a published kolo before
// its first game) is not "already played": the note says what keeps it and how to clear it. A table with a game, a
// running game or a Nedolazak still keeps the team as played. Run with `npm run test:db` on a throwaway database.

const tag = `tdl${Date.now()}`;
const teams: Record<string, number> = {};

async function seat(a: string, b: string, data: Record<string, unknown> = {}) {
  return (await prisma.round.create({data: {team1_id: teams[a], team2_id: teams[b], round_number: 1, table_number: 1, ...data}})).id;
}

before(async () => {
  for (const name of ["skica", "objavljeno", "igrala", "igra", "nedolazak", "preskocen", "zatvoren", "pobjede", "protivnik"]) {
    teams[name] = (await prisma.team.create({data: {team_name: `${tag} ${name}`}})).team_id;
  }
  await seat("skica", "protivnik", {draft_order: 1});
  await seat("objavljeno", "protivnik", {status: "PUBLISHED", published_at: new Date()});
  const played = await seat("igrala", "protivnik", {status: "PUBLISHED", published_at: new Date()});
  await prisma.match.create({data: {round_id: played, player_pair1_score: MATCH_THRESHOLD, player_pair2_score: 30}});
  const running = await seat("igra", "protivnik", {status: "PUBLISHED", published_at: new Date()});
  await prisma.ongoingMatch.create({data: {round_id: running}});
  const published = {status: "PUBLISHED", published_at: new Date()};
  await seat("nedolazak", "protivnik", {...published, attendance: "NO_SHOW", attendance_team_id: teams.protivnik, attendance_at: new Date()});
  await seat("preskocen", "protivnik", {...published, attendance: "SKIPPED", attendance_at: new Date()});
  await seat("zatvoren", "protivnik", {...published, open: false});
  await seat("pobjede", "protivnik", {...published, team1_wins: 1});
});

after(async () => {
  const ids = Object.values(teams);
  const rounds = (await prisma.round.findMany({where: {OR: [{team1_id: {in: ids}}, {team2_id: {in: ids}}]}, select: {id: true}})).map((r) => r.id);
  await prisma.match.deleteMany({where: {round_id: {in: rounds}}});
  await prisma.ongoingMatch.deleteMany({where: {round_id: {in: rounds}}});
  await prisma.team.deleteMany({where: {team_name: {startsWith: tag}}});
});

test("a team seated only in a Skica is kept with the note that it is at an unplayed table, not that it has played", async () => {
  assert.equal(await teamDeleteBlocker(teams.skica), TEAM_DELETE_SEATED);
  await assert.rejects(deleteTeam(teams.skica), {message: TEAM_DELETE_SEATED});
  assert.equal(await prisma.team.count({where: {team_id: teams.skica}}), 1);
});

test("a team at a published table with no game yet gets the same unplayed-table note", async () => {
  assert.equal(await teamDeleteBlocker(teams.objavljeno), TEAM_DELETE_SEATED);
});

test("a table with a finished game, a running game, a Nedolazak, a skip, a won game or a closed table keeps the team as already played", async () => {
  for (const name of ["igrala", "igra", "nedolazak", "preskocen", "zatvoren", "pobjede"]) {
    assert.equal(await teamDeleteBlocker(teams[name]), TEAM_DELETE_PLAYED, name);
  }
  assert.equal(await teamDeleteBlocker(teams.protivnik), TEAM_DELETE_PLAYED);
});
