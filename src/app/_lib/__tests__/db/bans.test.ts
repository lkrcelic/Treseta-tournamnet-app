import assert from "node:assert/strict";
import {after, before, test} from "node:test";
import {prisma} from "@/app/_lib/prisma";
import {leagueDateString} from "@/app/_lib/dates";
import {activeBans, autoBanTeam, banPlayer, banTeam, changeBan, liftBan, teamPlayBans} from "@/app/_lib/service/bans/bans";
import {Viewer} from "@/app/_lib/players/privacy";

// Zabrana prijava against a real Postgres (#91): a team's ban holds for the ticked players through via rows and a new
// one replaces it, the longest ban in force wins (Trajno beats a date; expired and lifted ones don't count), a team's own
// ban beats its players', Promijeni moves the via rows, Ukini lifts with or without the players, and a no-show in Kolo 1
// bans a team once per tournament. Run with `npm run test:db` and DATABASE_URL on a throwaway database with the
// migrations applied.

const tag = `ban${Date.now()}`;
const TODAY = leagueDateString();
const dayAfter = (days: number) => new Date(Date.parse(`${TODAY}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

let admin: Viewer;
let tournamentId = 0;
const players: number[] = [];
const teams: number[] = [];
// a team named `${tag} <name>` with fresh players `${tag}<name>1`… (last names A, B, C… so ties sort by name)
async function team(name: string, size = 2): Promise<{id: number; players: number[]}> {
  const ids: number[] = [];
  for (let i = 1; i <= size; i++) {
    const p = await prisma.player.create({
      data: {username: `${tag}${name}${i}`.toLowerCase(), email: `${tag}${name}${i}@example.com`, password_hash: "x", player_role: "PLAYER", first_name: `${name}${i}`, last_name: String.fromCharCode(64 + i)},
    });
    ids.push(p.id);
    players.push(p.id);
  }
  const t = await prisma.team.create({data: {team_name: `${tag} ${name}`, teamPlayers: {create: ids.map((player_id) => ({player_id}))}}});
  teams.push(t.team_id);
  return {id: t.team_id, players: ids};
}

const inForce = (where: object) => prisma.signupBan.findMany({where: {...where, lifted_at: null}, orderBy: {id: "asc"}});
const sorted = (ids: (number | null)[]) => [...ids].sort((a, b) => a! - b!);

before(async () => {
  const a = await prisma.player.create({data: {username: `${tag}admin`, email: `${tag}admin@example.com`, password_hash: "x", player_role: "ADMIN", first_name: "Admin", last_name: tag}});
  players.push(a.id);
  admin = {id: a.id, player_role: "ADMIN"};
  tournamentId = (await prisma.tournament.create({data: {tournament_name: `${tag} turnir`, date: day(TODAY)}})).tournament_id;
});

after(async () => {
  await prisma.signupBan.deleteMany({where: {OR: [{team_id: {in: teams}}, {player_id: {in: players}}]}});
  await prisma.tournament.delete({where: {tournament_id: tournamentId}});
  await prisma.team.deleteMany({where: {team_id: {in: teams}}});
  await prisma.player.deleteMany({where: {id: {in: players}}});
  await prisma.$disconnect();
});

test("a team's ban holds for the ticked players only, and a new ban replaces it with its player rows", async () => {
  const t = await team("Akužavci", 3);
  await banTeam(t.id, {until: dayAfter(10), reason: "prva", player_ids: [t.players[0], t.players[2]]}, admin);
  const [first] = await inForce({team_id: t.id});
  assert.equal(first.reason, "prva");
  assert.equal(first.created_by, admin.id);
  const via = await inForce({via_ban_id: first.id});
  assert.deepEqual(
    via.map((b) => b.player_id),
    [t.players[0], t.players[2]]
  );
  assert.ok(via.every((b) => b.until?.toISOString().slice(0, 10) === dayAfter(10) && b.reason === "prva"));

  // no player_ids: all of its players; the first ban and its player rows are lifted
  await banTeam(t.id, {until: null, reason: "druga"}, admin);
  const lifted = await prisma.signupBan.findMany({where: {OR: [{id: first.id}, {via_ban_id: first.id}]}});
  assert.ok(lifted.every((b) => b.lifted_at != null && b.lifted_by === admin.id));
  const now = await inForce({team_id: t.id});
  assert.equal(now.length, 1);
  assert.equal(now[0].until, null);
  assert.deepEqual(sorted((await inForce({via_ban_id: now[0].id})).map((b) => b.player_id)), sorted(t.players));

  // a player not on the team is left out
  await banTeam(t.id, {until: null, reason: "", player_ids: [t.players[1], admin.id]}, admin);
  const [third] = await inForce({team_id: t.id});
  assert.deepEqual((await inForce({via_ban_id: third.id})).map((b) => b.player_id), [t.players[1]]);
});

test("a ban must last at least until tomorrow", async () => {
  const t = await team("Bura");
  await assert.rejects(banTeam(t.id, {until: TODAY, reason: ""}, admin), /barem do sutra/);
  await assert.rejects(banPlayer(t.players[0], {until: dayAfter(-1), reason: ""}, admin), /barem do sutra/);
  assert.equal(await prisma.signupBan.count({where: {OR: [{team_id: t.id}, {player_id: {in: t.players}}]}}), 0);
  // until tomorrow is the shortest ban
  await banPlayer(t.players[1], {until: dayAfter(1), reason: ""}, admin);
  assert.equal((await activeBans({playerIds: [t.players[1]]})).players.get(t.players[1])?.until, dayAfter(1));
});

test("the longest ban in force wins: Trajno beats a date, an expired or lifted ban doesn't count", async () => {
  const t = await team("Čarobnjaci");
  const [p] = t.players;
  await prisma.signupBan.createMany({
    data: [
      // ran out today: the player may sign up again today
      {player_id: p, until: day(TODAY), reason: "isteklo"},
      // lifted, though it would be the longest
      {player_id: p, until: null, reason: "ukinuto", lifted_at: new Date()},
      {player_id: p, until: day(dayAfter(5)), reason: "kraće"},
      {player_id: p, until: day(dayAfter(30)), reason: "duže"},
    ],
  });
  assert.equal((await activeBans({playerIds: [p]})).players.get(p)?.reason, "duže");

  await prisma.signupBan.create({data: {player_id: p, until: null, reason: "trajno"}});
  assert.equal((await activeBans({playerIds: [p]})).players.get(p)?.until, null);

  // only an expired ban: none in force
  const q = t.players[1];
  await prisma.signupBan.create({data: {player_id: q, until: day(TODAY), reason: "isteklo"}});
  assert.equal((await activeBans({playerIds: [q]})).players.has(q), false);
});

test("a team's own ban keeps it from the nights before its players' longer ones; else its longest player ban, ties by name", async () => {
  const own = await team("Dva baje");
  await banTeam(own.id, {until: dayAfter(3), reason: "", player_ids: []}, admin);
  await banPlayer(own.players[0], {until: null, reason: ""}, admin);

  const players = await team("Esi");
  await banPlayer(players.players[0], {until: dayAfter(5), reason: ""}, admin);
  await banPlayer(players.players[1], {until: dayAfter(20), reason: ""}, admin);

  const tie = await team("Fante");
  await banPlayer(tie.players[1], {until: dayAfter(7), reason: ""}, admin);
  await banPlayer(tie.players[0], {until: dayAfter(7), reason: ""}, admin);

  const free = await team("Gospoda");

  const bans = await teamPlayBans([own.id, players.id, tie.id, free.id]);
  assert.deepEqual(bans.get(own.id), {until: dayAfter(3), player: null, player_id: null});
  assert.deepEqual(bans.get(players.id), {until: dayAfter(20), player: "Esi2 B", player_id: players.players[1]});
  assert.deepEqual(bans.get(tie.id), {until: dayAfter(7), player: "Fante1 A", player_id: tie.players[0]});
  assert.equal(bans.has(free.id), false);
});

test("Promijeni lifts the unticked players' rows, adds the newly ticked and moves the end and reason of the rest", async () => {
  const t = await team("Herčevi", 3);
  await banTeam(t.id, {until: dayAfter(10), reason: "stari", player_ids: [t.players[0], t.players[1]]}, admin);
  const [ban] = await inForce({team_id: t.id});
  const [kept] = await inForce({via_ban_id: ban.id, player_id: t.players[0]});

  await changeBan(ban.id, {until: dayAfter(40), reason: "novi", player_ids: [t.players[0], t.players[2]]}, admin);

  const after = await prisma.signupBan.findUniqueOrThrow({where: {id: ban.id}});
  assert.equal(after.until?.toISOString().slice(0, 10), dayAfter(40));
  assert.equal(after.reason, "novi");
  assert.equal(after.lifted_at, null);
  const via = await inForce({via_ban_id: ban.id});
  assert.deepEqual(via.map((b) => b.player_id).sort(), [t.players[0], t.players[2]].sort());
  // the kept player's row is the same row, moved
  assert.ok(via.some((b) => b.id === kept.id));
  assert.ok(via.every((b) => b.until?.toISOString().slice(0, 10) === dayAfter(40) && b.reason === "novi"));
  const dropped = await prisma.signupBan.findFirstOrThrow({where: {via_ban_id: ban.id, player_id: t.players[1]}});
  assert.ok(dropped.lifted_at != null);

  // a lifted ban can't be changed
  await liftBan(ban.id, true, admin);
  await assert.rejects(changeBan(ban.id, {until: null, reason: ""}, admin), /više ne vrijedi/);
});

test("Promijeni without player_ids keeps the same players and moves their end and reason with the team's", {todo: "#116"}, async () => {
  const t = await team("Lumbarda");
  await banTeam(t.id, {until: dayAfter(10), reason: "stari"}, admin);
  const [ban] = await inForce({team_id: t.id});
  await changeBan(ban.id, {until: null, reason: "trajno"}, admin);
  const via = await inForce({via_ban_id: ban.id});
  assert.deepEqual(sorted(via.map((b) => b.player_id)), sorted(t.players));
  assert.ok(via.every((b) => b.until == null && b.reason === "trajno"));
});

test("Ukini ends the team's ban alone or with its players' bans, and lifting twice changes nothing", async () => {
  const alone = await team("Irci");
  await banTeam(alone.id, {until: null, reason: ""}, admin);
  const [a] = await inForce({team_id: alone.id});
  await liftBan(a.id, false, admin);
  assert.equal((await inForce({team_id: alone.id})).length, 0);
  // the players stay banned through it ("preko ekipe")
  const {players: held} = await activeBans({playerIds: alone.players});
  assert.equal(held.size, 2);
  assert.equal(held.get(alone.players[0])?.via_team?.team_id, alone.id);

  const all = await team("Jugo");
  await banTeam(all.id, {until: dayAfter(9), reason: ""}, admin);
  const [b] = await inForce({team_id: all.id});
  await liftBan(b.id, true, admin);
  const liftedAt = (await prisma.signupBan.findUniqueOrThrow({where: {id: b.id}})).lifted_at;
  assert.equal((await activeBans({teamIds: [all.id], playerIds: all.players})).players.size, 0);
  assert.equal((await activeBans({teamIds: [all.id]})).teams.size, 0);

  await liftBan(b.id, true, admin);
  assert.deepEqual((await prisma.signupBan.findUniqueOrThrow({where: {id: b.id}})).lifted_at, liftedAt);
  await assert.rejects(liftBan(2_000_000_000, false, admin), /ne postoji/);
});

test("a no-show in Kolo 1 bans the team and its players once per tournament", async () => {
  const t = await team("Kartaši");
  const tournament = {tournament_id: tournamentId, tournament_name: `${tag} turnir`};
  await prisma.$transaction((tx) => autoBanTeam(tx, t.id, tournament, dayAfter(60)));
  await prisma.$transaction((tx) => autoBanTeam(tx, t.id, tournament, dayAfter(90)));

  const own = await prisma.signupBan.findMany({where: {team_id: t.id}});
  assert.equal(own.length, 1);
  assert.equal(own[0].until?.toISOString().slice(0, 10), dayAfter(60));
  assert.equal(own[0].created_by, null);
  assert.equal(own[0].reason, `Nedolazak u 1. kolu · ${tag} turnir`);
  assert.deepEqual(sorted((await prisma.signupBan.findMany({where: {via_ban_id: own[0].id}})).map((b) => b.player_id)), sorted(t.players));

  // lifted by an admin, it still isn't given again for the same tournament
  await liftBan(own[0].id, true, admin);
  await prisma.$transaction((tx) => autoBanTeam(tx, t.id, tournament, dayAfter(60)));
  assert.equal(await prisma.signupBan.count({where: {team_id: t.id}}), 1);
});
