import type {CSSProperties} from "react";

// How a long name fits its box (FitText): the first step it fits in, else the last one, which ends in "…". fits(scale,
// lines) says whether the name fits in that many lines at that share of the box's font size. Two ways (the user, 8.12.):
// - Option A, NAME_STEPS ("three steps for the team name: 1. normal, 2. a bit smaller font, 3. tiny font for two
//   rows"): a team's name, wherever it sits in a box of its own (Upis igre first, then cards, rows, standings); the box
//   may grow by the second line.
// - Option B, ONE_LINE_STEPS ("box lokacije se nikad ne proširuje … nemoj nikada u dva reda lomiti ime lokacije"): a name
//   that must stay on one line so its box never grows, as the place's row on Početna's cards: full size, then a bit
//   smaller, then "…" at that size. Never two lines.
// - Option C, TWO_LINE_STEPS ("očekujemo moguće širenje u 2 reda … a ako ne ide u 2 reda, da bude centrirano, tako da
//   su plavi boksovi jednaki"): a big name whose box is always two lines high, so cards side by side are as tall, as the
//   league's or tournament's name on Početna's cards: one or two lines at full size (the caller's box centres one line
//   in the two lines' height), then two lines a bit smaller, then "…" at that size. Never three lines; both lines keep
//   the box's own line height (ownLineHeight).
export type Fit = {scale: number; lines: 1 | 2; ownLineHeight?: boolean};

export const NAME_STEPS: readonly Fit[] = [
  {scale: 1, lines: 1},
  {scale: 0.85, lines: 1},
  {scale: 0.72, lines: 2},
];

export const ONE_LINE_STEPS: readonly Fit[] = [
  {scale: 1, lines: 1},
  {scale: 0.85, lines: 1},
];

export const TWO_LINE_STEPS: readonly Fit[] = [
  {scale: 1, lines: 2, ownLineHeight: true},
  {scale: 0.85, lines: 2, ownLineHeight: true},
];

// Option D, ROW_NAME_STEPS ("ime natjecanja koje ide u dva reda" bigger; the user, 17.12., canvas Natjecanja · datumska
// kartica i imena, C; DECISIONS 166): a competition's name in a Natjecanja row: one line at full size, then two lines at full size,
// then "…" on the second line. Never smaller, never three lines; the row grows by the second line.
export const ROW_NAME_STEPS: readonly Fit[] = [
  {scale: 1, lines: 1},
  {scale: 1, lines: 2},
];

export function fitLines(fits: (scale: number, lines: 1 | 2) => boolean, steps: readonly Fit[] = NAME_STEPS): Fit {
  return steps.find((s) => fits(s.scale, s.lines)) ?? steps[steps.length - 1];
}

// The box a name is fitted to, the room around it and the name: FitText fits it again when any of them changes. A shorter
// screen (SHORT, SHORTER) changes the font size at the same width, so the width alone is not enough. A box as wide as its
// name (a chevron or a pill right after it, or a team link only as wide as the name) keeps its width when more room opens
// up around it, so the room counts too: the widths of the two elements around it (the link, and the cell it sits in). A
// row that stays on screen can get another team (standings after a round). A box with no width yet (hidden) is not fitted.
export type FitBox = {width: number; room: readonly number[]; fontSize: string; text: string};

export function refits(last: FitBox | null, now: FitBox): boolean {
  if (now.width <= 0) return false;
  if (last === null) return true;
  const roomChanged = last.room.length !== now.room.length || last.room.some((w, i) => w !== now.room[i]);
  return roomChanged || last.width !== now.width || last.fontSize !== now.fontSize || last.text !== now.text;
}

// The name, laid out wrapping freely, fits in `lines` when the browser gives it no more line boxes than that (one client
// rect a line) and none of them passes the box's right edge (a word longer than the box; half a pixel for rounding).
export function fitsLines(rects: readonly {right: number}[], right: number, lines: 1 | 2): boolean {
  return rects.length <= lines && rects.every((r) => r.right <= right + 0.5);
}

// The two tiny lines' line height: tight, so two lines take little more than one (2 × 0.72 × 1.15 ≈ 1.66 of the font).
// Option C's two lines keep the box's line height instead (ownLineHeight): its box is two of those lines high.
export const TWO_LINES_HEIGHT = 1.15;

// Option C's lines are as tight as the card's name (1.02), so a capital's accent (Ć, Č, Š, Ž) reaches above the first
// line's box, and the clip cut it off. The clip (and FitText's box around it) has this much room above the name, given
// back by a negative margin, so nothing moves and nothing is cut. Only above: below the second line the third would show.
export const ACCENT_ROOM = "0.2em";
export const accentRoom = {paddingTop: ACCENT_ROOM, marginTop: `-${ACCENT_ROOM}`} as const;

// How the name is drawn at a step. One line keeps the line height of the place it sits in (a standings row, a card), so
// a name that fits looks as it did before FitText; it ends in "…" only past the last step. Two tiny lines break a word
// that is longer than a line (one long word, or a name held together by a no-break space) instead of cutting it off at
// the box's edge without "…".
export function stepStyle(fit: Fit): CSSProperties {
  const one = fit.lines === 1;
  return {
    display: one ? "block" : "-webkit-box",
    WebkitBoxOrient: "vertical",
    WebkitLineClamp: one ? "none" : 2,
    whiteSpace: one ? "nowrap" : "normal",
    overflowWrap: one ? "normal" : "anywhere",
    textOverflow: "ellipsis",
    overflow: "hidden",
    fontSize: `${fit.scale}em`,
    lineHeight: one || fit.ownLineHeight ? undefined : TWO_LINES_HEIGHT,
    ...(fit.ownLineHeight && accentRoom),
  };
}
