import {prisma} from "@/app/_lib/prisma";
import type {Side} from "@/app/_lib/game/scoring";
import {blokHandError, type BlokHandInput, gameScore, gameState, gameWinner, type MatchEnd, scoreHand} from "@/app/_lib/blok/rules";
import {GAME_FINISHED, GAME_NOT_OVER, GAME_OVER, NO_SUCH_HAND} from "@/app/_lib/blok/device";
import {type DealDir, DEFAULT_DEAL_DIR, isDealDir, isSeat, nextDealer, type Seat} from "@/app/_lib/blok/dealer";
import {HANDS_CHANGED, HandsChangedWarning, InvalidResultError} from "@/app/_lib/validation/validateResult";
import {NotFoundError} from "@/app/_lib/service/admin/tables";
import type {Viewer} from "@/app/_lib/players/privacy";
import {assertMayPlay, GAME_NOT_FOUND, HAND_SELECT, handData, handView, lockGame, type Tx} from "./core";

// A partija's hands and its end. Every change locks the partija's row first: two phones on one partija (any player of
// either team, answer 23) take turns, and a hand saved from the other phone meanwhile makes this one ask first, as at a
// league table (expectedHands, HandsChangedWarning).

function checkHand(hand: BlokHandInput, declarations: boolean, end: MatchEnd) {
  const error = blokHandError(hand, declarations, end);
  if (error) throw new InvalidResultError(error);
}

// the partija's hands in their order (Treseta: its winner comes from the hands, not only the score: the target rises at
// a level score, and "s ovim dosta" wins with fewer points)
async function gameHands(tx: Tx, gameId: number) {
  const hands = await tx.blokHand.findMany({where: {game_id: gameId}, select: HAND_SELECT, orderBy: {id: "asc"}});
  return hands.map(handView);
}

// a "s ovim dosta" that doesn't reach the target, or a second one, is refused, as at a league table (and any one na prolaz)
function checkCall(hands: BlokHandInput[], target: number, end: MatchEnd) {
  const call = gameState(hands, target, end).callError;
  if (call) throw new InvalidResultError(call);
}

// Upiši igru. expectedHands: how many hands the scorepad showed when it opened the entry; null when the player has
// answered that it is a new hand.
export async function addBlokHand(viewer: Viewer, gameId: number, hand: BlokHandInput, expectedHands: number | null): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const game = await lockGame(tx, gameId);
    await assertMayPlay(viewer, game.series, tx);
    if (game.finished_at) throw new InvalidResultError(GAME_FINISHED);
    checkHand(hand, game.series.declarations, game.series.match_end);
    const count = await tx.blokHand.count({where: {game_id: gameId}});
    if (expectedHands != null && expectedHands !== count) throw new HandsChangedWarning(HANDS_CHANGED, count);
    const hands = await gameHands(tx, gameId);
    if (gameWinner(hands, game.series.target, game.series.match_end) != null) throw new InvalidResultError(GAME_OVER);
    checkCall([...hands, hand], game.series.target, game.series.match_end);
    const scored = scoreHand(hand);
    // Tko miješa: the hand was dealt by the partija's dealer, and the next one is dealt by the one after them
    const dealer = isSeat(game.dealer) ? game.dealer : null;
    const dir = isDealDir(game.series.deal_dir) ? game.series.deal_dir : DEFAULT_DEAL_DIR;
    await tx.blokHand.create({data: {game_id: gameId, ...handData(scored), dealer}});
    await tx.blokGame.update({
      where: {id: gameId},
      data: {score1: {increment: scored.totals[0]}, score2: {increment: scored.totals[1]}, played_at: new Date(), dealer: dealer == null ? null : nextDealer(dealer, dir)},
    });
  });
}

// A correction of a hand of a partija still being played (a tap on the hand)
export async function editBlokHand(viewer: Viewer, handId: number, hand: BlokHandInput): Promise<void> {
  const found = await prisma.blokHand.findUnique({where: {id: handId}, select: {game_id: true}});
  if (!found) throw new NotFoundError(NO_SUCH_HAND);
  await prisma.$transaction(async (tx) => {
    const game = await lockGame(tx, found.game_id);
    await assertMayPlay(viewer, game.series, tx);
    if (game.finished_at) throw new InvalidResultError(GAME_FINISHED);
    checkHand(hand, game.series.declarations, game.series.match_end);
    checkCall((await gameHands(tx, game.id)).map((h) => (h.id === handId ? hand : h)), game.series.target, game.series.match_end);
    await tx.blokHand.update({where: {id: handId}, data: handData(scoreHand(hand))});
    await rescore(tx, game.id);
  });
}

// the partija's score from its hands again
async function rescore(tx: Tx, gameId: number) {
  const score = gameScore(await gameHands(tx, gameId));
  await tx.blokGame.update({where: {id: gameId}, data: {score1: score[0], score2: score[1], played_at: new Date()}});
}

// Završi partiju: won by the side its hands say (matchState). Pressed on two phones, the second finds it finished and goes on to
// the same win screen.
export async function finishBlokGame(viewer: Viewer, gameId: number): Promise<{winner: Side}> {
  return prisma.$transaction(async (tx) => {
    const game = await lockGame(tx, gameId);
    await assertMayPlay(viewer, game.series, tx);
    if (game.finished_at && game.winner) return {winner: game.winner as Side};
    const winner = gameWinner(await gameHands(tx, gameId), game.series.target, game.series.match_end);
    if (winner == null) throw new InvalidResultError(GAME_NOT_OVER);
    await tx.blokGame.update({where: {id: gameId}, data: {winner, finished_at: new Date()}});
    return {winner};
  });
}

// Tko miješa sljedeću igru?: a player of the partija sets who deals the next hand and the serija's direction (the
// round goes on from them). dealer is a seat as side 1's phone sees the table (the screen turns it, tableSeat).
export async function setBlokDealing(viewer: Viewer, gameId: number, dealer: Seat, dealDir: DealDir): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const game = await lockGame(tx, gameId);
    await assertMayPlay(viewer, game.series, tx);
    if (game.finished_at) throw new InvalidResultError(GAME_FINISHED);
    await tx.blokGame.update({where: {id: gameId}, data: {dealer}});
    await tx.blokSeries.update({where: {id: game.series.id}, data: {deal_dir: dealDir}});
  });
}

// the partija a hand belongs to (for the routes that only get the hand)
export async function gameOfHand(handId: number): Promise<number> {
  const hand = await prisma.blokHand.findUnique({where: {id: handId}, select: {game_id: true}});
  if (!hand) throw new NotFoundError(GAME_NOT_FOUND);
  return hand.game_id;
}
