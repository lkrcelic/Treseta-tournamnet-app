// Trešeta blok's rules of play (Bela's REDESIGN_PLAN.md package 5, Treseta's REDESIGN_SYNC_PLAN.md Phase 3): a hand
// ("igra") is a league hand (_lib/game/scoring.ts: 11 points, or a custom hand typed freely, and zvanja 3 and 4), a
// partija runs to its serija's target as a league match does (matchState: teams level at or above the target play on
// to a target 10 higher, and "s ovim dosta" wins with the hand that reaches it), or, in a serija "na prolaz" (its Kraj
// partije, as a tournament's), the side with more points wins once one is at the target and a level score plays one
// more hand; a serija counts the partije each side won. Framework free: the server saves what these say, the screens and a guest's phone draw from the same
// functions. Treseta's own version of Bela's rules.ts (Bela's game: the trump caller, pad, štiglja, 1001).

import {
  DEFAULT_MATCH_END,
  handError,
  handTotals,
  hasZvanja,
  MATCH_ENDS,
  type MatchEnd,
  matchState,
  NO_ZVANJA,
  zvanjaColumns,
  zvanjaError,
  zvanjaPoints,
  type PlayedHand,
  type Side,
  type ZvanjaCounts,
} from "@/app/_lib/game/scoring";

export const BLOK_TARGETS = [31, 41, 51] as const;
export type BlokTarget = (typeof BLOK_TARGETS)[number];
export const DEFAULT_TARGET: BlokTarget = 41;

export const isBlokTarget = (n: unknown): n is BlokTarget => BLOK_TARGETS.includes(n as BlokTarget);

// Kraj partije (Treseta's, as a tournament's): "s ovim dosta" (the default) or "na prolaz"
export {DEFAULT_MATCH_END, type MatchEnd};
export const isMatchEnd = (x: unknown): x is MatchEnd => MATCH_ENDS.includes(x as MatchEnd);

export type Pair<T> = [T, T];

// A hand as Upis igre enters it: each side's points (11 together, or a custom hand typed freely), the zvanja each side
// called (counts of 3 and 4; a custom hand has none), and the side that called "s ovim dosta" on it (only on a custom
// hand, as at a league table)
export type BlokHandInput = {
  gamePoints: Pair<number>;
  zvanja: Pair<ZvanjaCounts>;
  custom: boolean;
  dosta: Side | null;
};

// The hand with what it counts: each side's total (its points and its zvanja)
export type BlokHand = BlokHandInput & {totals: Pair<number>};

export const DOSTA_CUSTOM_ERROR = "„S ovim dosta” se zove samo na ručnoj igri.";
export const NO_ZVANJA_ERROR = "Ova serija se igra bez zvanja.";
// na prolaz has no custom hand: Kaput (11 : 0) takes Ručno's key, as at a tournament table
export const NO_CUSTOM_NA_PROLAZ = "Na prolaz nema ručnog unosa: upiši igru normalno (Kaput je 11 : 0).";

// Why the hand can't be saved, or null. declarations false: a serija without zvanja; end: its Kraj partije
export function blokHandError(hand: BlokHandInput, declarations: boolean, end: MatchEnd = DEFAULT_MATCH_END): string | null {
  if (end === "NA_PROLAZ" && hand.custom) return NO_CUSTOM_NA_PROLAZ;
  const points = handError(hand.gamePoints[0], hand.gamePoints[1], hand.custom);
  if (points) return points;
  if (!declarations && !hand.custom && (hasZvanja(hand.zvanja[0]) || hasZvanja(hand.zvanja[1]))) return NO_ZVANJA_ERROR;
  const zvanja = zvanjaError(hand.zvanja[0], hand.zvanja[1], {custom: hand.custom, declarations});
  if (zvanja) return zvanja;
  if (hand.dosta != null && !hand.custom) return DOSTA_CUSTOM_ERROR;
  return null;
}

// the hand as the league's match rules play it
export const playedHand = (hand: BlokHandInput): PlayedHand => ({
  team1_game_points: hand.gamePoints[0],
  team2_game_points: hand.gamePoints[1],
  ...zvanjaColumns(hand.zvanja[0], hand.zvanja[1]),
  dosta_side: hand.dosta,
});

// The hand's totals: each side's points and zvanja
export function scoreHand(hand: BlokHandInput): BlokHand {
  const [t1, t2] = handTotals(playedHand(hand));
  return {...hand, totals: [t1, t2]};
}

export {zvanjaPoints, NO_ZVANJA};

// A partija's score: its hands added up
export function gameScore(hands: {totals: Pair<number>}[]): Pair<number> {
  return hands.reduce<Pair<number>>((s, h) => [s[0] + h.totals[0], s[1] + h.totals[1]], [0, 0]);
}

// A partija as the league's match rules play its hands by the serija's Kraj partije: the score, the target it is at now
// ("s ovim dosta": raised by 10 each time the sides were level at or above it), its winner (1 or 2, null while it is
// still played), why a "s ovim dosta" can't stand (null when it can) and, na prolaz, whether the sides are level at or
// above the target (one more hand)
export type GameState = {score: Pair<number>; target: number; winner: Side | null; calledBy: Side | null; callError: string | null; levelAtTarget: boolean};

export function gameState(hands: BlokHandInput[], target: number, end: MatchEnd = DEFAULT_MATCH_END): GameState {
  const m = matchState(hands.map(playedHand), target, end);
  return {score: [m.score1, m.score2], target: m.target, winner: m.winner, calledBy: m.calledBy, callError: m.callError, levelAtTarget: m.levelAtTarget};
}

export const gameWinner = (hands: BlokHandInput[], target: number, end: MatchEnd = DEFAULT_MATCH_END): Side | null => gameState(hands, target, end).winner;

// The sides that may call "s ovim dosta" on a custom hand added to these: those it takes to the partija's target
// (matchState's own rule: the call stands only with the hand that reaches it); none na prolaz
export function dostaSides(hands: BlokHandInput[], hand: BlokHandInput, target: number, end: MatchEnd = DEFAULT_MATCH_END): Side[] {
  if (end === "NA_PROLAZ") return [];
  const before = gameState(hands, target);
  if (before.winner != null || !hand.custom) return [];
  const [t1, t2] = scoreHand(hand).totals;
  const after: Pair<number> = [before.score[0] + t1, before.score[1] + t2];
  return ([1, 2] as const).filter((s) => after[s - 1] >= before.target);
}

// The win screen's numbers per side: the points of the zvanja it called, Kaput (hands it took 11 : 0) and Dosta (the
// times it won by calling "s ovim dosta"). Treseta's: Bela's Padovi, Rušenja, Zvao adut and Štiglje are its game's.
export type SideStats = {zvanja: number; kaput: number; dosta: number};
export const NO_STATS: SideStats = {zvanja: 0, kaput: 0, dosta: 0};

export function handStats(hands: BlokHandInput[]): Pair<SideStats> {
  const side = (s: 0 | 1): SideStats => {
    const me = (s + 1) as Side;
    return hands.reduce<SideStats>(
      (acc, h) => ({
        zvanja: acc.zvanja + zvanjaPoints(h.zvanja[s]),
        kaput: acc.kaput + (!h.custom && h.gamePoints[s] === 11 && h.gamePoints[1 - s] === 0 ? 1 : 0),
        dosta: acc.dosta + (h.dosta === me ? 1 : 0),
      }),
      NO_STATS
    );
  };
  return [side(0), side(1)];
}

export function addStats(a: Pair<SideStats>, b: Pair<SideStats>): Pair<SideStats> {
  const add = (x: SideStats, y: SideStats): SideStats => ({zvanja: x.zvanja + y.zvanja, kaput: x.kaput + y.kaput, dosta: x.dosta + y.dosta});
  return [add(a[0], b[0]), add(a[1], b[1])];
}

export const anyZvanja = (hand: BlokHandInput) => hasZvanja(hand.zvanja[0]) || hasZvanja(hand.zvanja[1]);

// A serija's standing over its finished partije: the partije each side won (the tally, "7 : 5") and the points each
// scored in them. An unfinished partija doesn't count yet.
export type Tally = {wins: Pair<number>; points: Pair<number>; games: number};

export function seriesTally(games: {winner: Side | null; score: Pair<number>}[]): Tally {
  return games.reduce<Tally>(
    (t, g) =>
      g.winner == null
        ? t
        : {
            wins: [t.wins[0] + (g.winner === 1 ? 1 : 0), t.wins[1] + (g.winner === 2 ? 1 : 0)],
            points: [t.points[0] + g.score[0], t.points[1] + g.score[1]],
            games: t.games + 1,
          },
    {wins: [0, 0], points: [0, 0], games: 0}
  );
}

// The tally after each finished partija, in the order they were finished (Povijest: "4 : 4" after the partija)
export function tallyAfterEach<G extends {winner: Side | null}>(games: G[]): {game: G; tally: Pair<number>}[] {
  let w1 = 0;
  let w2 = 0;
  return games
    .filter((g) => g.winner != null)
    .map((game) => {
      if (game.winner === 1) w1 += 1;
      else w2 += 1;
      return {game, tally: [w1, w2] as Pair<number>};
    });
}

// Flips a side's numbers for a viewer on side 2 (the viewer's own side is always on the left, in green, as at a
// league table)
export function forSide<T>(pair: Pair<T>, viewerSide: Side): Pair<T> {
  return viewerSide === 1 ? pair : [pair[1], pair[0]];
}
