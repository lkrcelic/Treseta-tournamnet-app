// How much a one-line text shrinks to fit its box (FitText): 1 when it fits, else the share of the box it needs, never
// below min (a long name then ends in "…"). Rounded down to a hundredth, so the result always fits. Before the box
// or the text has a width (not laid out yet) nothing shrinks.
export function fitScale(available: number, needed: number, min: number): number {
  if (!(needed > 0) || !(available > 0) || needed <= available) return 1;
  return Math.max(min, Math.floor((available / needed) * 100) / 100);
}
