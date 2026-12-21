// Upis igre (Bela's canvas BlokUpisIgre, on Treseta's hand): one screen with the side the keypad types for, the zvanja
// and the points. The same keys as the league's hand entry: a digit is appended to the picked side's points and the
// other side gets the rest of 11; Ručno makes it a custom hand, each side typed on its own (and no zvanja), as at a
// league table; X clears the points. In a serija "na prolaz" Kaput takes Ručno's key: 11 : 0 to the picked side. Pure, so the rules are tested without a screen. Treseta's own version of Bela's
// entry.ts (Bela: who called trumps, štiglja, zvanja by their points).

import {canAddZvanje, CUSTOM_HAND_MAX, HAND_POINTS, NO_ZVANJA, zvanjaPoints, type Side, type Zvanje, type ZvanjaCounts} from "@/app/_lib/game/scoring";
import {blokHandError, type BlokHandInput, DEFAULT_MATCH_END, dostaSides, type MatchEnd, type Pair} from "./rules";

export type HandEntry = {
  gamePoints: Pair<number>;
  zvanja: Pair<ZvanjaCounts>;
  // Ručno: a custom hand, each side's points typed on their own
  custom: boolean;
  // the side the keypad and the zvanja buttons write to
  active: Side;
  // the next digit starts a new number (after picking a side or opening a saved hand)
  fresh: boolean;
};

const idx = (s: Side) => (s - 1) as 0 | 1;
const other = (s: Side): Side => (s === 1 ? 2 : 1);

export function newEntry(active: Side): HandEntry {
  return {gamePoints: [0, 0], zvanja: [{...NO_ZVANJA}, {...NO_ZVANJA}], custom: false, active, fresh: true};
}

// a saved hand opened again for a correction (its "s ovim dosta" is asked again after Spremi)
export function entryOf(hand: BlokHandInput, active: Side): HandEntry {
  return {gamePoints: [...hand.gamePoints], zvanja: [{...hand.zvanja[0]}, {...hand.zvanja[1]}], custom: hand.custom, active, fresh: true};
}

export function pickSide(e: HandEntry, side: Side): HandEntry {
  return {...e, active: side, fresh: true};
}

export function typeDigit(e: HandEntry, digit: number): HandEntry {
  const n = (e.fresh ? 0 : e.gamePoints[idx(e.active)]) * 10 + digit;
  if (e.custom) {
    if (n > CUSTOM_HAND_MAX) return e;
    const points: Pair<number> = [...e.gamePoints];
    points[idx(e.active)] = n;
    return {...e, gamePoints: points, fresh: false};
  }
  if (n > HAND_POINTS) return e;
  const points: Pair<number> = e.active === 1 ? [n, HAND_POINTS - n] : [HAND_POINTS - n, n];
  return {...e, gamePoints: points, fresh: false};
}

export function clearPoints(e: HandEntry): HandEntry {
  return {...e, gamePoints: [0, 0], fresh: true};
}

// Ručno on and off: a custom hand has no zvanja, and the points start again
export function toggleCustom(e: HandEntry): HandEntry {
  return {...e, custom: !e.custom, gamePoints: [0, 0], zvanja: e.custom ? e.zvanja : [{...NO_ZVANJA}, {...NO_ZVANJA}], fresh: true};
}

// Kaput (a serija "na prolaz"): 11 : 0 to the picked side, a normal hand that keeps the zvanja typed
export function setKaput(e: HandEntry): HandEntry {
  return {...e, custom: false, gamePoints: e.active === 1 ? [HAND_POINTS, 0] : [0, HAND_POINTS], fresh: true};
}

// one more zvanje of `value` for the picked side, while the cards allow it (canAddZvanje) and the serija plays zvanja
export function addZvanje(e: HandEntry, value: Zvanje, declarations: boolean): HandEntry {
  if (!declarations || e.custom || !canAddZvanje(e.zvanja[0], e.zvanja[1], e.active, value)) return e;
  const zvanja: Pair<ZvanjaCounts> = [{...e.zvanja[0]}, {...e.zvanja[1]}];
  zvanja[idx(e.active)][value] += 1;
  return {...e, zvanja};
}

export function clearZvanja(e: HandEntry): HandEntry {
  const zvanja: Pair<ZvanjaCounts> = [{...e.zvanja[0]}, {...e.zvanja[1]}];
  zvanja[idx(e.active)] = {...NO_ZVANJA};
  return {...e, zvanja};
}

// how many of each zvanje the side has (the counts on the buttons)
export const zvanjaCounts = (e: HandEntry, side: Side): ZvanjaCounts => e.zvanja[idx(side)];

// whether the picked side may have one more zvanje of `value` (the button is off otherwise)
export const canAdd = (e: HandEntry, value: Zvanje, declarations: boolean): boolean =>
  declarations && !e.custom && canAddZvanje(e.zvanja[0], e.zvanja[1], e.active, value);

// the hand as it is saved, or null while it has no points yet
export function entryHand(e: HandEntry, dosta: Side | null = null): BlokHandInput | null {
  if (e.gamePoints[0] === 0 && e.gamePoints[1] === 0) return null;
  return {gamePoints: [...e.gamePoints], zvanja: [{...e.zvanja[0]}, {...e.zvanja[1]}], custom: e.custom, dosta: e.custom ? dosta : null};
}

// Spremi: the hand, or why it can't be saved yet
export function entryToSave(e: HandEntry, declarations: boolean, dosta: Side | null = null, end: MatchEnd = DEFAULT_MATCH_END): {hand: BlokHandInput} | {error: string} {
  const hand = entryHand(e, dosta);
  if (!hand) return {error: "Upiši bodove igre."};
  const error = blokHandError(hand, declarations, end);
  return error ? {error} : {hand};
}

// The Σ line under each side: what Spremi will save, its points and its zvanja
export function entryPreview(e: HandEntry): {sums: Pair<number>} {
  return {sums: [e.gamePoints[0] + zvanjaPoints(e.zvanja[0]), e.gamePoints[1] + zvanjaPoints(e.zvanja[1])]};
}

// After Spremi: the sides the "s ovim dosta" question names for this hand, the ones it took to the target (none for a
// hand that isn't custom, none na prolaz). A correction (editIndex, 0-based) counts only the hands before it, as the
// partija played them.
export function askDosta(hands: BlokHandInput[], editIndex: number | null, hand: BlokHandInput, target: number, end: MatchEnd = DEFAULT_MATCH_END): Side[] {
  return dostaSides(editIndex == null ? hands : hands.slice(0, editIndex), hand, target, end);
}

export {other as otherSide};
