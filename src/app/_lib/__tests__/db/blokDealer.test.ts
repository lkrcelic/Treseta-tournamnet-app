import assert from "node:assert/strict";
import {after, before, test} from "node:test";
import {prisma} from "@/app/_lib/prisma";
import {addBlokHand, finishBlokGame, setBlokDealing} from "@/app/_lib/service/blok/games";
import {getMiVi, importMiVi, nextMiVi, nextTeamGame, restartMiVi, startMiVi, startTeamSeries} from "@/app/_lib/service/blok/series";
import {addHand, newMiVi} from "@/app/_lib/blok/device";
import {gameView} from "@/app/_lib/service/blok/core";
import {firstDealer, nextDealer, type Seat, seatSide} from "@/app/_lib/blok/dealer";
import type {BlokHandInput} from "@/app/_lib/blok/rules";

// Tko miješa in the database (dizajn B, the user 19.12.): a new serija's first partija gets a random dealer and the
// chosen direction, every hand keeps who dealt it and passes the deal on, a player of the serija changes the dealer and
// the direction, Restart gives the deal back to the first hand's dealer, and the next partija starts with the winners'
// player who comes next. Run with `npm run test:db` on a throwaway database (npm run test:db:local).

const tag = `bd${Date.now()}`;
const players: {id: number; player_role: string}[] = [];
const teams: number[] = [];

const miWins: BlokHandInput = {gamePoints: [11, 0], zvanja: [{3: 0, 4: 1}, {3: 0, 4: 0}], custom: false, dosta: null};
// (Treseta: 18 a hand, so two of them reach 31)
const miBig: BlokHandInput = {gamePoints: [11, 0], zvanja: [{3: 1, 4: 1}, {3: 0, 4: 0}], custom: false, dosta: null};
const viWins: BlokHandInput = {gamePoints: [0, 11], zvanja: [{3: 0, 4: 0}, {3: 0, 4: 1}], custom: false, dosta: null};

before(async () => {
  for (let i = 0; i < 6; i++) {
    const p = await prisma.player.create({
      data: {username: `${tag}p${i}`, email: `${tag}p${i}@test.invalid`, password_hash: "x", player_role: "PLAYER", first_name: `Igrač${i}`, last_name: tag},
      select: {id: true, player_role: true},
    });
    players.push(p);
  }
  // A: players 0, 1 · B: 2, 3 · player 4 in no team, player 5 for Mi · Vi
  for (const [name, ids] of [
    ["A", [0, 1]],
    ["B", [2, 3]],
  ] as const) {
    const team = await prisma.team.create({data: {team_name: `${tag} ${name}`, teamPlayers: {create: ids.map((i) => ({player_id: players[i].id}))}}});
    teams.push(team.team_id);
  }
});

after(async () => {
  await prisma.blokSeries.deleteMany({where: {OR: [{owner_id: {in: players.map((p) => p.id)}}, {team1_id: {in: teams}}]}});
  await prisma.team.deleteMany({where: {team_name: {startsWith: tag}}});
  await prisma.player.deleteMany({where: {id: {in: players.map((p) => p.id)}}});
  await prisma.$disconnect();
});

const P = (i: number) => players[i];
const lineup = (): [[number, number], [number, number]] => [
  [P(0).id, P(1).id],
  [P(2).id, P(3).id],
];
const handDealers = async (gameId: number) => (await prisma.blokHand.findMany({where: {game_id: gameId}, orderBy: {id: "asc"}, select: {dealer: true}})).map((h) => h.dealer);

test("Mi · Vi: the first dealer is random, each hand keeps its dealer and the deal goes on in the chosen direction", async () => {
  await startMiVi(P(5), 41, true, -1);
  const view = (await getMiVi(P(5)))!;
  assert.equal(view.series.dealDir, -1);
  assert.ok(view.dealer != null && view.dealer >= 0 && view.dealer <= 3);
  const first = view.dealer as Seat;
  await addBlokHand(P(5), view.id, miWins, 0);
  await addBlokHand(P(5), view.id, viWins, 1);
  assert.deepEqual(await handDealers(view.id), [first, nextDealer(first, -1)]);
  assert.equal((await getMiVi(P(5)))!.dealer, nextDealer(nextDealer(first, -1), -1));
});

test("Tko miješa sets who deals next and the direction; Restart gives the deal back to the first hand's dealer", async () => {
  const view = (await getMiVi(P(5)))!;
  const first = (await handDealers(view.id))[0] as Seat;
  await setBlokDealing(P(5), view.id, 3, 1);
  let now = (await getMiVi(P(5)))!;
  assert.equal(now.dealer, 3);
  assert.equal(now.series.dealDir, 1);
  await addBlokHand(P(5), view.id, miWins, null);
  now = (await getMiVi(P(5)))!;
  // Desni dealt it, udesno Partner deals next
  assert.equal((await handDealers(view.id))[2], 3);
  assert.equal(now.dealer, 2);
  await restartMiVi(P(5));
  assert.equal((await getMiVi(P(5)))!.dealer, first);
  // another player can't change it
  await assert.rejects(setBlokDealing(P(4), view.id, 0, 1), /Serija ne postoji/);
});

test("the next Mi · Vi partija starts with the winners' player who comes next after the last hand's dealer", async () => {
  const view = (await getMiVi(P(5)))!;
  // (Treseta: three hands of 15 reach 41)
  await addBlokHand(P(5), view.id, viWins, null);
  await addBlokHand(P(5), view.id, viWins, null);
  await addBlokHand(P(5), view.id, viWins, null);
  await finishBlokGame(P(5), view.id);
  const dealers = await handDealers(view.id);
  const last = dealers[dealers.length - 1] as Seat;
  await nextMiVi(P(5));
  const next = (await getMiVi(P(5)))!;
  assert.notEqual(next.id, view.id);
  assert.equal(next.dealer, firstDealer({lastDealer: last, winner: 2}, 1));
  assert.equal(seatSide(next.dealer as Seat), 2);
  // a finished partija's dealer can't be changed any more
  await assert.rejects(setBlokDealing(P(5), view.id, 0, 1), /završena/);
});

test("a team serija: its direction from the settings, either team's players change the dealer, the next partija goes to the winners", async () => {
  const gameId = await startTeamSeries(P(0), {team1Id: teams[0], team2Id: teams[1], target: 31, declarations: true, dealDir: 1, players: lineup()});
  const view = await gameView(gameId, P(2));
  assert.equal(view.series.dealDir, 1);
  assert.ok(view.dealer != null);
  // a player of the other team sets it; a player of neither team is refused
  await setBlokDealing(P(2), gameId, 1, 1);
  await assert.rejects(setBlokDealing(P(4), gameId, 0, 1), /tvoje ekipe/);
  await addBlokHand(P(2), gameId, miBig, 0);
  await addBlokHand(P(0), gameId, miBig, 1);
  assert.deepEqual(await handDealers(gameId), [1, 0]);
  await finishBlokGame(P(0), gameId);
  const nextId = await nextTeamGame(P(3), (await prisma.blokGame.findUniqueOrThrow({where: {id: gameId}, select: {series_id: true}})).series_id, lineup());
  // Ja dealt last, udesno Desni (side 2) comes next; side 1 won, so Partner
  assert.equal((await gameView(nextId, P(0))).dealer, 2);
});

test("the tables refuse a seat outside 0–3 and a direction other than 1 or -1", async () => {
  const view = (await getMiVi(P(5)))!;
  await assert.rejects(prisma.blokGame.update({where: {id: view.id}, data: {dealer: 4}}));
  await assert.rejects(prisma.blokSeries.update({where: {id: view.series.id}, data: {deal_dir: 0}}));
});

test("a guest's Mi · Vi brought to the account keeps its direction, its hands' dealers and who deals next", async () => {
  let device = newMiVi(41, true, new Date(), -1, () => 0.3);
  device = addHand(addHand(device, miWins), viWins);
  await importMiVi(P(5), device);
  const view = (await getMiVi(P(5)))!;
  assert.equal(view.series.dealDir, -1);
  assert.deepEqual(await handDealers(view.id), device.games[0].dealers);
  assert.equal(view.dealer, device.games[0].dealer);
});
