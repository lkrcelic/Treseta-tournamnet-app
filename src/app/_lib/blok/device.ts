// A guest's Mi · Vi, kept on the phone (answer 8: on the server for a logged-in player, on the device for a guest). One
// serija (answer 36) with its partije, each with its hands; the same rules as the server's (rules.ts). Pure: the
// screen keeps it in localStorage (useDeviceMiVi), and the first Blok visit after logging in sends it to the account
// (answer 42), where the server checks every hand again.

import type {Side} from "@/app/_lib/game/scoring";
import type {BlokGameView} from "@/app/_interfaces/blok";
import {
  addStats,
  blokHandError,
  type BlokHand,
  type BlokHandInput,
  type BlokTarget,
  DEFAULT_MATCH_END,
  gameScore,
  gameState,
  gameWinner,
  handStats,
  isBlokTarget,
  isMatchEnd,
  type MatchEnd,
  NO_STATS,
  type Pair,
  scoreHand,
  type SideStats,
} from "./rules";
import {type DealDir, DEFAULT_DEAL_DIR, firstDealer, isDealDir, isSeat, nextDealer, randomSeat, type Seat} from "./dealer";

// Tko miješa (_lib/blok/dealer.ts): dealer is who deals the partija's next hand, dealers[i] who dealt hand i (null for a
// hand saved before Tko miješa); dealDir the serija's direction. A copy from before Tko miješa reads back without them.
// matchEnd: the serija's Kraj partije (Treseta's); a copy from before it reads back as "s ovim dosta".
export type DeviceGame = {hands: BlokHand[]; dealers: (Seat | null)[]; dealer: Seat | null; startedAt: string; playedAt: string; finishedAt: string | null; winner: Side | null};
export type DeviceMiVi = {v: 1; target: BlokTarget; declarations: boolean; matchEnd: MatchEnd; dealDir: DealDir; createdAt: string; games: DeviceGame[]};

export const GAME_OVER = "Partija je gotova: završi je ili ispravi igru.";
export const GAME_NOT_OVER = "Partija još nije gotova.";
export const NO_SUCH_HAND = "Te igre više nema.";
export const GAME_FINISHED = "Partija je već završena.";

const newGame = (now: string, dealer: Seat | null): DeviceGame => ({hands: [], dealers: [], dealer, startedAt: now, playedAt: now, finishedAt: null, winner: null});

// a new serija: the first partija's dealer is random
export function newMiVi(
  target: BlokTarget,
  declarations: boolean,
  now: Date = new Date(),
  dealDir: DealDir = DEFAULT_DEAL_DIR,
  random: () => number = Math.random,
  matchEnd: MatchEnd = DEFAULT_MATCH_END
): DeviceMiVi {
  const at = now.toISOString();
  return {v: 1, target, declarations, matchEnd, dealDir, createdAt: at, games: [newGame(at, randomSeat(random))]};
}

// the partija being played: the last one, unless it is finished
export function openGame(s: DeviceMiVi): DeviceGame | null {
  const last = s.games[s.games.length - 1];
  return last && last.finishedAt == null ? last : null;
}

// the partija on the scorepad: the open one, else the last finished one (its win screen)
export const currentGame = (s: DeviceMiVi): DeviceGame | null => s.games[s.games.length - 1] ?? null;

function withOpen(s: DeviceMiVi, change: (g: DeviceGame) => DeviceGame): DeviceMiVi {
  const open = openGame(s);
  if (!open) throw new Error(GAME_FINISHED);
  return {...s, games: [...s.games.slice(0, -1), change(open)]};
}

export function addHand(s: DeviceMiVi, hand: BlokHandInput, now: Date = new Date()): DeviceMiVi {
  const error = blokHandError(hand, s.declarations, s.matchEnd);
  if (error) throw new Error(error);
  return withOpen(s, (g) => {
    if (gameWinner(g.hands, s.target, s.matchEnd) != null) throw new Error(GAME_OVER);
    const hands = [...g.hands, scoreHand(hand)];
    // a "s ovim dosta" that doesn't reach the target (or a second one) is refused, as at a league table
    const call = gameState(hands, s.target, s.matchEnd).callError;
    if (call) throw new Error(call);
    // the partija's dealer dealt it; the one after them deals the next
    return {
      ...g,
      hands,
      dealers: [...g.dealers, g.dealer],
      dealer: g.dealer == null ? null : nextDealer(g.dealer, s.dealDir),
      playedAt: now.toISOString(),
    };
  });
}

// Tko miješa sljedeću igru?: who deals the open partija's next hand, and the serija's direction
export function setDealing(s: DeviceMiVi, dealer: Seat, dealDir: DealDir): DeviceMiVi {
  return {...withOpen(s, (g) => ({...g, dealer})), dealDir};
}

// a correction of the open partija's hand number `index` (0-based)
export function editHand(s: DeviceMiVi, index: number, hand: BlokHandInput, now: Date = new Date()): DeviceMiVi {
  const error = blokHandError(hand, s.declarations, s.matchEnd);
  if (error) throw new Error(error);
  return withOpen(s, (g) => {
    if (index < 0 || index >= g.hands.length) throw new Error(NO_SUCH_HAND);
    const hands = g.hands.map((h, i) => (i === index ? scoreHand(hand) : h));
    const call = gameState(hands, s.target, s.matchEnd).callError;
    if (call) throw new Error(call);
    return {...g, hands, playedAt: now.toISOString()};
  });
}

// Završi partiju: the open partija is won by the side its score says
export function finishGame(s: DeviceMiVi, now: Date = new Date()): DeviceMiVi {
  return withOpen(s, (g) => {
    const winner = gameWinner(g.hands, s.target, s.matchEnd);
    if (winner == null) throw new Error(GAME_NOT_OVER);
    return {...g, winner, finishedAt: now.toISOString()};
  });
}

// Restart on Mi · Vi's scorepad (note d1): the partija starts again from 0 : 0, without asking; the serija's tally stays
// (Tko miješa: the first hand is dealt again by the one who dealt it)
export function restartGame(s: DeviceMiVi, now: Date = new Date()): DeviceMiVi {
  return withOpen(s, (g) => newGame(now.toISOString(), g.dealers[0] ?? g.dealer));
}

// Nova partija after a finished one: the next partija of the same serija, dealt first by the winners' player who comes
// next in the round
export function nextGame(s: DeviceMiVi, now: Date = new Date(), random: () => number = Math.random): DeviceMiVi {
  if (openGame(s)) return s;
  const last = s.games[s.games.length - 1];
  const dealer = firstDealer(last ? {lastDealer: last.dealers[last.dealers.length - 1] ?? null, winner: last.winner} : null, s.dealDir, random);
  return {...s, games: [...s.games, newGame(now.toISOString(), dealer)]};
}

// What the phone held, read back: null when it isn't a Mi · Vi of this shape (an older or a broken copy is dropped)
export function parseDeviceMiVi(raw: unknown, random: () => number = Math.random): DeviceMiVi | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Partial<DeviceMiVi>;
  if (s.v !== 1 || !isBlokTarget(s.target) || typeof s.declarations !== "boolean" || typeof s.createdAt !== "string" || !Array.isArray(s.games)) return null;
  const matchEnd = isMatchEnd(s.matchEnd) ? s.matchEnd : DEFAULT_MATCH_END;
  const games: DeviceGame[] = [];
  for (const g of s.games) {
    if (!g || typeof g !== "object" || !Array.isArray(g.hands) || typeof g.startedAt !== "string") return null;
    const hands: BlokHand[] = [];
    for (const h of g.hands as BlokHand[]) {
      if (!isHandInput(h) || blokHandError(h, s.declarations, matchEnd)) return null;
      hands.push(scoreHand(h));
    }
    // Treseta: a "s ovim dosta" that doesn't stand, which addHand and editHand would have refused
    if (gameState(hands, s.target, matchEnd).callError) return null;
    const finishedAt = typeof g.finishedAt === "string" ? g.finishedAt : null;
    const winner = finishedAt ? gameWinner(hands, s.target, matchEnd) : null;
    if (finishedAt && winner == null) return null;
    // Tko miješa: a copy from before it has no dealers; the partija being played then gets a random one
    const dealers = hands.map((_, i) => (Array.isArray(g.dealers) && isSeat(g.dealers[i]) ? g.dealers[i] : null));
    const dealer = isSeat(g.dealer) ? g.dealer : finishedAt ? null : randomSeat(random);
    games.push({hands, dealers, dealer, startedAt: g.startedAt, playedAt: typeof g.playedAt === "string" ? g.playedAt : g.startedAt, finishedAt, winner});
  }
  // only the last partija may be unfinished
  if (games.slice(0, -1).some((g) => g.finishedAt == null)) return null;
  const dealDir = isDealDir(s.dealDir) ? s.dealDir : DEFAULT_DEAL_DIR;
  return {v: 1, target: s.target, declarations: s.declarations, matchEnd, dealDir, createdAt: s.createdAt, games: games.length ? games : [newGame(s.createdAt, randomSeat(random))]};
}

const isPair = (p: unknown, item: (x: unknown) => boolean): boolean => Array.isArray(p) && p.length === 2 && p.every(item);
const isInt = (x: unknown) => Number.isInteger(x);

export function isHandInput(h: unknown): h is BlokHandInput {
  if (!h || typeof h !== "object") return false;
  const x = h as BlokHandInput;
  return (
    isPair(x.gamePoints, isInt) &&
    isPair(x.zvanja, (z) => !!z && typeof z === "object" && isInt((z as Record<number, unknown>)[3]) && isInt((z as Record<number, unknown>)[4])) &&
    typeof x.custom === "boolean" &&
    (x.dosta === null || x.dosta === 1 || x.dosta === 2)
  );
}

// the tally of finished partije and the open partija's score, as Blok's home and the scorepad show them
export function deviceSummary(s: DeviceMiVi): {wins: Pair<number>; points: Pair<number>; open: {score: Pair<number>; hands: number; playedAt: string} | null; lastPlayedAt: string} {
  const wins: Pair<number> = [0, 0];
  const points: Pair<number> = [0, 0];
  for (const g of s.games) {
    if (g.winner == null) continue;
    wins[g.winner - 1] += 1;
    const score = gameScore(g.hands);
    points[0] += score[0];
    points[1] += score[1];
  }
  const open = openGame(s);
  const last = s.games[s.games.length - 1];
  return {
    wins,
    points,
    open: open && open.hands.length > 0 ? {score: gameScore(open.hands), hands: open.hands.length, playedAt: open.playedAt} : null,
    lastPlayedAt: last?.finishedAt ?? last?.playedAt ?? s.createdAt,
  };
}

// The guest's Mi · Vi as the scorepad and the win screen read a server's partija (BlokGameView): its partija on the
// scorepad (the open one, else the last finished one), the hands numbered by their place, no public page
export function deviceGameView(s: DeviceMiVi): BlokGameView {
  const game = currentGame(s) ?? newGame(s.createdAt, null);
  return viewOf(s, game, s.games.length);
}

// The win screen of the guest's last finished partija, which Blok's row opens (DECISIONS 125): null while none is
// finished. Only an open partija can come after it, so the serija's tally is the one it finished with.
export function deviceResultView(s: DeviceMiVi): BlokGameView | null {
  const at = s.games.map((g) => g.winner != null).lastIndexOf(true);
  return at < 0 ? null : viewOf(s, s.games[at], at + 1);
}

function viewOf(s: DeviceMiVi, game: DeviceGame, id: number): BlokGameView {
  const summary = deviceSummary(s);
  const finished = s.games.filter((g) => g.winner != null);
  const stats = finished.reduce<Pair<SideStats>>((acc, g) => addStats(acc, handStats(g.hands)), [NO_STATS, NO_STATS]);
  return {
    id,
    publicId: null,
    series: {
      id: 0,
      kind: "MI_VI",
      target: s.target,
      declarations: s.declarations,
      matchEnd: s.matchEnd,
      dealDir: s.dealDir,
      publicId: null,
      sides: [
        {name: "Mi", teamId: null, photoUrl: null},
        {name: "Vi", teamId: null, photoUrl: null},
      ],
      viewerSide: 1,
      tally: summary.wins,
      points: summary.points,
      stats,
      games: finished.length,
    },
    hands: game.hands.map((h, i) => ({...h, id: i})),
    score: gameScore(game.hands),
    winner: game.winner,
    finishedAt: game.finishedAt,
    players: [],
    stats: handStats(game.hands),
    dealer: game.dealer,
  };
}
