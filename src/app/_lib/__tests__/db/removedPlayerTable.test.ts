import assert from "node:assert/strict";
import {after, before, test} from "node:test";
import {Player} from "@prisma/client";
import {prisma} from "@/app/_lib/prisma";
import {canPlayRound} from "@/app/_lib/service/auth/requireUser";
import {removePlayerFromTeam} from "@/app/_lib/service/team/addPlayer";
import {saveLineup} from "@/app/_lib/service/round/lineup";

// #124: a player taken out of their team (Ekipa · Ukloni, or Izađi iz ekipe) while sitting at tonight's table keeps
// that table: they are in its lineup (Tko igra), so they finish the match and their hand isn't refused with "Ne igraš
// u ovoj rundi.". Only for the open table they were picked for: a player of the team who wasn't picked, a finished
// table and a stranger stay out. Run with `npm run test:db` on a throwaway database with the migrations applied.

const tag = `rp${Date.now()}`;
const teams: number[] = [];
const players: number[] = [];
const rounds: number[] = [];
let stranger: Player;
// team A: three players, the first two picked for the table; team B: two players
const rosters: Player[][] = [];

const today = () => new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);

async function player(name: string): Promise<Player> {
  const p = await prisma.player.create({
    data: {first_name: tag, last_name: name, username: `${tag}${name}`.toLowerCase().slice(0, 20), password_hash: "x", email: `${tag}${name}@test.local`.toLowerCase(), player_role: "PLAYER"},
  });
  players.push(p.id);
  return p;
}

// a published table of tonight with the picked lineup saved through Tko igra / Započni igru (saveLineup); open: false =
// already played (the lineup is saved while it was open, as at the table)
async function table(open: boolean): Promise<number> {
  const round = await prisma.round.create({
    data: {team1_id: teams[0], team2_id: teams[1], round_number: 1, round_date: today(), status: "PUBLISHED", published_at: new Date(), matches_per_round: 1, open: true},
  });
  rounds.push(round.id);
  await saveLineup(round.id, {
    teams: [
      {team_id: teams[0], player_ids: rosters[0].slice(0, 2).map((p) => p.id)},
      {team_id: teams[1], player_ids: rosters[1].map((p) => p.id)},
    ],
  });
  if (!open) await prisma.round.update({where: {id: round.id}, data: {open: false}});
  return round.id;
}

before(async () => {
  stranger = await player("str");
  for (const [name, size] of [["A", 3], ["B", 2]] as const) {
    const team = await prisma.team.create({data: {team_name: `${tag} ${name}`}});
    teams.push(team.team_id);
    const members: Player[] = [];
    for (let i = 1; i <= size; i++) members.push(await player(`${name}${i}`));
    for (const m of members) await prisma.teamPlayer.create({data: {team_id: team.team_id, player_id: m.id}});
    rosters.push(members);
  }
});

after(async () => {
  await prisma.roundPlayer.deleteMany({where: {round_id: {in: rounds}}});
  await prisma.round.deleteMany({where: {id: {in: rounds}}});
  await prisma.teamPlayer.deleteMany({where: {team_id: {in: teams}}});
  await prisma.team.deleteMany({where: {team_id: {in: teams}}});
  await prisma.player.deleteMany({where: {id: {in: players}}});
  await prisma.$disconnect();
});

test("a player taken out of the team during tonight's match still plays the table they were picked for", async () => {
  const open = await table(true);
  const finished = await table(false);
  const [picked, partner, benched] = rosters[0];

  assert.equal(await removePlayerFromTeam(teams[0], picked.id), true);
  assert.equal(await removePlayerFromTeam(teams[0], benched.id), true);

  assert.equal(await canPlayRound(picked, open), true);
  assert.equal(await canPlayRound(partner, open), true);
  // not picked for the table, and now off the team
  assert.equal(await canPlayRound(benched, open), false);
  // a played table isn't reopened for them
  assert.equal(await canPlayRound(picked, finished), false);
  assert.equal(await canPlayRound(stranger, open), false);
});
