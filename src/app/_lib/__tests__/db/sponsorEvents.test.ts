import assert from "node:assert/strict";
import {after, before, test} from "node:test";
import {prisma} from "@/app/_lib/prisma";
import {GAME_MINUTES_DEFAULT} from "@/app/_lib/gameTime";
import {SPONSOR_EVENTS_MAX} from "@/app/_lib/rateLimiting/accountLimiting";
import {recordSponsorEvent} from "@/app/_lib/service/sponsors/sponsors";

// A player can't inflate a sponsor's counts (#13): each player's views and clicks count only up to SPONSOR_EVENTS_MAX
// an hour, kept in the database so it holds across serverless instances; another player still counts.
// Run with `npm run test:db` and DATABASE_URL on a throwaway database with the migrations applied (it adds its own
// league, sponsor and players and removes them afterwards). Never point it at production.

const tag = `se${Date.now()}`;
let leagueId = 0;
let sponsorId = 0;
const players: number[] = [];

before(async () => {
  leagueId = (await prisma.league.create({data: {league_name: `${tag} liga`, game_minutes: GAME_MINUTES_DEFAULT}})).league_id;
  const sponsor = await prisma.sponsor.create({
    data: {name: `${tag} sponzor`, logo: Buffer.from([0]), logo_type: "image/png", logo_width: 1, logo_height: 1},
  });
  sponsorId = sponsor.id;
  await prisma.leagueSponsor.create({data: {league_id: leagueId, sponsor_id: sponsorId, position: 0}});
  for (const name of ["a", "b"]) {
    const player = await prisma.player.create({
      data: {username: `${tag}${name}`, email: `${tag}${name}@example.com`, password_hash: "x", player_role: "PLAYER", first_name: name, last_name: tag},
    });
    players.push(player.id);
  }
});

after(async () => {
  await prisma.loginFailure.deleteMany({where: {key: {in: players.map((p) => `sponsor:${p}`)}}});
  await prisma.league.delete({where: {league_id: leagueId}});
  await prisma.sponsor.delete({where: {id: sponsorId}});
  await prisma.player.deleteMany({where: {id: {in: players}}});
  await prisma.$disconnect();
});

async function counts() {
  const rows = await prisma.sponsorDailyStat.findMany({where: {sponsor_id: sponsorId, league_id: leagueId}});
  return {views: rows.reduce((s, r) => s + r.views, 0), clicks: rows.reduce((s, r) => s + r.clicks, 0)};
}

test("one player's events count only up to SPONSOR_EVENTS_MAX, the rest leave the counts alone", async () => {
  const [a] = players;
  for (let i = 0; i < SPONSOR_EVENTS_MAX; i++) {
    await recordSponsorEvent({league_id: leagueId, kind: "view", sponsor_ids: [sponsorId, sponsorId]}, a);
  }
  assert.deepEqual(await counts(), {views: SPONSOR_EVENTS_MAX, clicks: 0});

  for (let i = 0; i < 5; i++) await recordSponsorEvent({league_id: leagueId, kind: "view", sponsor_ids: [sponsorId]}, a);
  await recordSponsorEvent({league_id: leagueId, kind: "click", sponsor_ids: [sponsorId]}, a);
  assert.deepEqual(await counts(), {views: SPONSOR_EVENTS_MAX, clicks: 0});
});

test("another player's view and click still count", async () => {
  const [, b] = players;
  await recordSponsorEvent({league_id: leagueId, kind: "view", sponsor_ids: [sponsorId]}, b);
  await recordSponsorEvent({league_id: leagueId, kind: "click", sponsor_ids: [sponsorId]}, b);
  assert.deepEqual(await counts(), {views: SPONSOR_EVENTS_MAX + 1, clicks: 1});
});

test("once the hour is over the limited player counts again", async () => {
  const [a] = players;
  await prisma.$executeRaw`UPDATE "LoginFailure" SET "first_failure" = now() - interval '61 minutes' WHERE "key" = ${`sponsor:${a}`}`;
  await recordSponsorEvent({league_id: leagueId, kind: "view", sponsor_ids: [sponsorId]}, a);
  assert.deepEqual(await counts(), {views: SPONSOR_EVENTS_MAX + 2, clicks: 1});
});
