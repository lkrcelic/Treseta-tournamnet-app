import assert from "node:assert/strict";
import {after, before, test} from "node:test";
import {prisma} from "@/app/_lib/prisma";
import {CreateRoundDraft, CreateRoundDraftValidation} from "@/app/_lib/createRoundDraft";
import {getCreateRoundDraft, saveCreateRoundDraft} from "@/app/_lib/service/round/createRoundDraft";
import {deleteTeam} from "@/app/_lib/service/team/delete";

// Novo kolo's draft without sitting_out (DECISIONS 151): an admin's settings for tonight are saved and read back with
// the four fields the table still has, also from a page loaded before the column was dropped, and Obriši ekipu no
// longer touches the drafts. The clock is 19:45 in Zagreb on 16.12. Run with `npm run test:db` on a throwaway database.

const tag = `crd${Date.now()}`;
const NOW = new Date("2026-12-16T18:45:00.000Z");
let admin = 0;
let league = 0;
let team = 0;

before(async () => {
  admin = (await prisma.player.create({data: {username: `${tag}a`, email: `${tag}a@example.com`, password_hash: "x", player_role: "ADMIN", first_name: "A", last_name: tag}})).id;
  league = (await prisma.league.create({data: {league_name: `${tag} liga`, rounds_per_night: 2, start_time: "19:00"}})).league_id;
  team = (await prisma.team.create({data: {team_name: `${tag} ekipa`}})).team_id;
  await prisma.leagueTeam.create({data: {league_id: league, team_id: team}});
});

after(async () => {
  await prisma.createRoundDraft.deleteMany({where: {league_id: league}});
  await prisma.leagueTeam.deleteMany({where: {league_id: league}});
  await prisma.team.deleteMany({where: {team_name: {startsWith: tag}}});
  await prisma.league.deleteMany({where: {league_id: league}});
  await prisma.player.deleteMany({where: {id: admin}});
});

test("an old page's draft that still sends sitting_out is saved, and read back with Novo kolo's four settings only", async () => {
  const body = CreateRoundDraftValidation.parse({rounds: 3, window_size: 6, smoking_on: true, smoking_tables: [1, 2], sitting_out: [team]}) as CreateRoundDraft;
  assert.equal(await saveCreateRoundDraft(admin, league, body, NOW), true);
  assert.deepEqual(await getCreateRoundDraft(admin, league, NOW), {rounds: 3, window_size: 6, smoking_on: true, smoking_tables: [1, 2]});
});

test("Obriši ekipu deletes a team that never played while an admin has a Novo kolo draft for its league, and leaves the draft as it was", async () => {
  await saveCreateRoundDraft(admin, league, {rounds: 2, window_size: 8, smoking_on: false, smoking_tables: []}, NOW);
  const drafts = await prisma.createRoundDraft.findMany({where: {league_id: league}});
  assert.equal(drafts.length, 1);
  await deleteTeam(team);
  assert.equal(await prisma.team.count({where: {team_id: team}}), 0);
  assert.deepEqual(await prisma.createRoundDraft.findMany({where: {league_id: league}}), drafts);
});
