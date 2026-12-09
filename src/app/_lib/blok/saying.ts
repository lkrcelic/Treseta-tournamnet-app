// Izreka dana's text (DECISIONS 144): a saying has at most SAYING_MAX characters, and it gets smaller in steps by its
// length, so the card is always as high and never grows a line. 15 px is the smallest step, and it sets the limit:
// a full saying fits in three lines of it, beside the big suit in the card's corner.

export const SAYING_MAX = 80;
export const SAYING_TOO_LONG = `Izreka može imati najviše ${SAYING_MAX} znakova.`;

export type SayingStep = {max: number; size: number; lines: number};

// up to `max` characters at `size` px, in at most `lines` lines
export const SAYING_STEPS: readonly SayingStep[] = [
  {max: 25, size: 23, lines: 2},
  {max: 45, size: 19, lines: 2},
  {max: 60, size: 17, lines: 2},
  {max: SAYING_MAX, size: 15, lines: 3},
];

export const SAYING_LINE_HEIGHT = 1.15;

// the saying's box is as high as the tallest step, so every card is as high whatever the saying's length
export const SAYING_BOX = Math.ceil(Math.max(...SAYING_STEPS.map((s) => s.lines * s.size * SAYING_LINE_HEIGHT)));

export function sayingStep(length: number): SayingStep {
  return SAYING_STEPS.find((s) => length <= s.max) ?? SAYING_STEPS[SAYING_STEPS.length - 1];
}

// the line under the saying: the author, or "@anonimni igrač" when the author turned Prikaži moj username off
export function sayingAuthor(username: string | null): string {
  return username ? `@${username}` : "@anonimni igrač";
}
