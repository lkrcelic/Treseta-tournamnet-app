import assert from "node:assert/strict";
import {test} from "node:test";
import {dealOrder, firstDealer, nextDealer, randomSeat, type Seat, seatSide, tableSeat, viewerSeat} from "@/app/_lib/blok/dealer";
import {addHand, deviceGameView, type DeviceMiVi, finishGame, newMiVi, nextGame, openGame, parseDeviceMiVi, restartGame, setDealing} from "@/app/_lib/blok/device";
import {type BlokHandInput, gameWinner} from "@/app/_lib/blok/rules";

// Tko miješa (dizajn B, the user 19.12.): the deal goes round the table in the chosen direction, the first partija of a
// serija starts with a random dealer and every next one with the winning team's player who comes next in the round

test("udesno the deal goes Ja → Desni → Partner → Lijevi, ulijevo the other way", () => {
  assert.equal(dealOrder(1), "Ja → Desni → Partner → Lijevi");
  assert.equal(dealOrder(-1), "Ja → Lijevi → Partner → Desni");
  assert.deepEqual([0, 3, 2, 1].map((s) => nextDealer(s as Seat, 1)), [3, 2, 1, 0]);
  assert.deepEqual([0, 1, 2, 3].map((s) => nextDealer(s as Seat, -1)), [1, 2, 3, 0]);
});

test("Ja and Partner play for the first side, Lijevi and Desni for the second", () => {
  assert.deepEqual([0, 1, 2, 3].map((s) => seatSide(s as Seat)), [1, 2, 1, 2]);
});

test("a new partija starts with the winners' player who comes next after the last hand's dealer", () => {
  // Ja dealt last, udesno Desni (Vi) would be next: Mi won, so Partner deals
  assert.equal(firstDealer({lastDealer: 0, winner: 1}, 1), 2);
  // the same with Vi winning: Desni, the very next one
  assert.equal(firstDealer({lastDealer: 0, winner: 2}, 1), 3);
  // ulijevo from Desni: Ja comes next (Mi); Vi won, so Lijevi
  assert.equal(firstDealer({lastDealer: 3, winner: 2}, -1), 1);
  assert.equal(firstDealer({lastDealer: 3, winner: 1}, -1), 0);
  // every case: a player of the winning side, at most two steps on
  for (const last of [0, 1, 2, 3] as Seat[])
    for (const winner of [1, 2] as const)
      for (const dir of [1, -1] as const) {
        const d = firstDealer({lastDealer: last, winner}, dir);
        assert.equal(seatSide(d), winner);
        assert.ok(d === nextDealer(last, dir) || d === nextDealer(nextDealer(last, dir), dir));
      }
});

test("the first partija of a serija, or one after a partija without a known dealer, starts with a random dealer", () => {
  assert.equal(firstDealer(null, 1, () => 0), 0);
  assert.equal(firstDealer(null, 1, () => 0.99), 3);
  assert.equal(firstDealer({lastDealer: null, winner: 1}, 1, () => 0.5), 2);
  assert.equal(randomSeat(() => 0.999999), 3);
  const seen = new Set(Array.from({length: 400}, () => firstDealer(null, 1)));
  assert.equal(seen.size, 4);
});

test("a viewer of the second side sees the table turned, so their own team is Ja and Partner", () => {
  assert.deepEqual([0, 1, 2, 3].map((s) => viewerSeat(s as Seat, 1)), [0, 1, 2, 3]);
  // side 2's players sit at 1 and 3: for them those are Ja and Partner
  assert.equal(viewerSeat(1, 2), 0);
  assert.equal(viewerSeat(3, 2), 2);
  for (const s of [0, 1, 2, 3] as Seat[]) {
    assert.equal(tableSeat(viewerSeat(s, 2), 2), s);
    // the round goes the same way on both phones
    assert.equal(viewerSeat(nextDealer(s, 1), 2), nextDealer(viewerSeat(s, 2), 1));
  }
});

// ---------- a guest's Mi · Vi on the phone keeps the dealer the same way ----------

const T = new Date("2026-12-19T18:00:00Z");
const miWins: BlokHandInput = {gamePoints: [11, 0], zvanja: [{3: 0, 4: 1}, {3: 0, 4: 0}], custom: false, dosta: null};
const toEnd = (s: DeviceMiVi) => {
  let d = s;
  while (gameWinner(openGame(d)!.hands, d.target) == null) d = addHand(d, miWins, T);
  return d;
};

test("on a guest's phone the first dealer is random and each hand passes the deal on in the serija's direction", () => {
  const s = newMiVi(41, true, T, -1, () => 0.6);
  assert.equal(openGame(s)!.dealer, 2);
  const after = addHand(addHand(s, miWins, T), miWins, T);
  // Partner dealt, then (ulijevo) Desni; Ja deals next
  assert.deepEqual(openGame(after)!.dealers, [2, 3]);
  assert.equal(openGame(after)!.dealer, 0);
  assert.equal(deviceGameView(after).dealer, 0);
  assert.equal(deviceGameView(after).series.dealDir, -1);
});

test("Tko miješa on the phone sets the dealer and the direction, and Restart gives the deal back to the first hand's dealer", () => {
  const s = addHand(newMiVi(41, true, T, 1, () => 0), miWins, T);
  const changed = setDealing(s, 1, -1);
  assert.equal(openGame(changed)!.dealer, 1);
  assert.equal(changed.dealDir, -1);
  assert.equal(openGame(addHand(changed, miWins, T))!.dealer, 2);
  assert.equal(openGame(restartGame(addHand(changed, miWins, T), T))!.dealer, 0);
});

test("the next partija on the phone starts with the winners' player who comes next after the last dealer", () => {
  const done = finishGame(toEnd(newMiVi(31, true, T, 1, () => 0)), T);
  const g = done.games[0];
  const last = g.dealers[g.dealers.length - 1]!;
  const next = openGame(nextGame(done, T))!;
  assert.equal(seatSide(next.dealer!), 1);
  assert.equal(next.dealer, firstDealer({lastDealer: last, winner: 1}, 1));
});

test("a phone's copy from before Tko miješa still reads: udesno, no dealers for old hands, a random dealer to go on", () => {
  const old = {v: 1, target: 41, declarations: true, createdAt: T.toISOString(), games: [{hands: [{...miWins}], startedAt: T.toISOString(), playedAt: T.toISOString(), finishedAt: null, winner: null}]};
  const read = parseDeviceMiVi(old, () => 0.3)!;
  assert.equal(read.dealDir, 1);
  assert.deepEqual(read.games[0].dealers, [null]);
  assert.equal(read.games[0].dealer, 1);
});
