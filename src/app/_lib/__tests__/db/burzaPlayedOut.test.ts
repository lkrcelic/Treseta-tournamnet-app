import assert from "node:assert/strict";
import {after, before, test} from "node:test";
import {Player} from "@prisma/client";
import {prisma} from "@/app/_lib/prisma";
import {leagueNight} from "@/app/_lib/dates";
import {createPost, listMyPosts, listOpenPosts} from "@/app/_lib/service/burza/burza";
import {mySchedule} from "@/app/_lib/service/league/schedule";

// #75: once tonight's league night is played out (its Broj kola played, every table closed), Burza treats it as over
// before 08:00 does: Trebam zamjenu no longer offers it (mySchedule), a new ad for it is refused, and its open ad is no
// longer listed in Burza (nor counted on Početna) and shows as Istekao in Moji oglasi. Next week's night is unaffected.
// Run with `npm run test:db` and DATABASE_URL on a throwaway database with the migrations applied.

const tag = `bpo${Date.now()}`;
const tonight = leagueNight();
const iso = tonight.toISOString().slice(0, 10);
const nextWeek = new Date(tonight.getTime() + 7 * 24 * 60 * 60 * 1000);
const nextIso = nextWeek.toISOString().slice(0, 10);
let league = 0;
let player: Player;
let mate = 0;
const teams: number[] = [];

const ad = (night: string) =>
  ({kind: "SUBSTITUTE", league_id: league, team_id: teams[0], night, with_player_id: mate, phone: "091 234 5678", note: "", save_phone: false}) as const;
const listed = async () => (await listOpenPosts(player)).filter((p) => p.league?.id === league).map((p) => p.night);
const mine = async () => (await mySchedule({id: player.id, player_role: "PLAYER"})).leagues.find((l) => l.league_id === league)!;

before(async () => {
  player = await prisma.player.create({data: {username: `${tag}p`, email: `${tag}p@example.com`, password_hash: "x", player_role: "PLAYER", first_name: "P", last_name: tag}});
  mate = (await prisma.player.create({data: {username: `${tag}m`, email: `${tag}m@example.com`, password_hash: "x", player_role: "PLAYER", first_name: "M", last_name: tag}})).id;
  for (const name of ["A", "B"]) {
    teams.push(
      (await prisma.team.create({data: {team_name: `${tag} ${name}`, ...(name === "A" && {teamPlayers: {create: [{player_id: player.id}, {player_id: mate}]}})}})).team_id
    );
  }
  // one Kolo a night, tonight and next week
  league = (await prisma.league.create({data: {league_name: `${tag} liga`, rounds_per_night: 1}})).league_id;
  await prisma.leagueNight.createMany({data: [tonight, nextWeek].map((night) => ({league_id: league, night}))});
  for (const t of teams) await prisma.leagueTeam.create({data: {league_id: league, team_id: t}});
});

after(async () => {
  await prisma.marketPost.deleteMany({where: {league_id: league}});
  await prisma.round.deleteMany({where: {leagueRounds: {some: {league_id: league}}}});
  await prisma.league.deleteMany({where: {league_id: league}});
  await prisma.team.deleteMany({where: {team_id: {in: teams}}});
  await prisma.player.deleteMany({where: {id: {in: [player.id, mate]}}});
  await prisma.$disconnect();
});

test("a night being played still takes substitute ads; once played out it doesn't, and its open ad is over", async () => {
  // Kolo 1 (the night's only one) is being played: tonight is still a night to ask for
  const kolo = await prisma.round.create({
    data: {
      team1_id: teams[0],
      team2_id: teams[1],
      open: true,
      round_number: 1,
      table_number: 1,
      round_date: tonight,
      status: "PUBLISHED",
      published_at: new Date(),
      leagueRounds: {create: {league_id: league}},
    },
  });
  assert.notEqual((await mine()).tonightPlayedOut, true);
  const posted = await createPost(player, ad(iso));
  assert.equal(posted.closed, false);
  assert.deepEqual(await listed(), [iso]);

  // the table closes: the night is played out
  await prisma.round.update({where: {id: kolo.id}, data: {open: false, team1_wins: 2}});
  assert.equal((await mine()).tonightPlayedOut, true);
  assert.deepEqual(await listed(), []);
  const my = await listMyPosts(player);
  assert.equal([...my.active, ...my.past].find((p) => p.id === posted.id)?.status, "EXPIRED");
  await assert.rejects(createPost(player, {...ad(iso), note: "još jedan"}), /Ta večer je već odigrana\./);

  // next week's night is offered and taken as before
  const next = await createPost(player, ad(nextIso));
  assert.equal(next.closed, false);
  assert.deepEqual(await listed(), [nextIso]);
});
