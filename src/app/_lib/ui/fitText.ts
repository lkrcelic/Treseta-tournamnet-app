// How a team's name fits its box (FitText; the user, 8.12.: "three steps for the team name: 1. normal, 2. a bit smaller
// font, 3. tiny font for two rows"): the first step it fits in, else the last one, whose second line then ends in "…".
// fits(scale, lines) says whether the name fits in that many lines at that share of the box's font size.
export type Fit = {scale: number; lines: 1 | 2};

export const NAME_STEPS: readonly Fit[] = [
  {scale: 1, lines: 1},
  {scale: 0.85, lines: 1},
  {scale: 0.72, lines: 2},
];

export function fitLines(fits: (scale: number, lines: 1 | 2) => boolean, steps: readonly Fit[] = NAME_STEPS): Fit {
  return steps.find((s) => fits(s.scale, s.lines)) ?? steps[steps.length - 1];
}

// The box a name is fitted to: FitText fits it again when either changes. A shorter screen (SHORT, SHORTER) changes the
// font size at the same width, so the width alone is not enough. A box with no width yet (hidden) is not fitted.
export type FitBox = {width: number; fontSize: string};

export function refits(last: FitBox | null, now: FitBox): boolean {
  if (now.width <= 0) return false;
  return last === null || last.width !== now.width || last.fontSize !== now.fontSize;
}

// The name, laid out wrapping freely, fits in `lines` when the browser gives it no more line boxes than that (one client
// rect a line) and none of them passes the box's right edge (a word longer than the box; half a pixel for rounding).
export function fitsLines(rects: readonly {right: number}[], right: number, lines: 1 | 2): boolean {
  return rects.length <= lines && rects.every((r) => r.right <= right + 0.5);
}
