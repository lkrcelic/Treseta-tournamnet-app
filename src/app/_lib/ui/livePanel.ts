// What Početna's "Poredak i kola" panel shows (status 3, REDESIGN_PLAN.md package 2b, DECISIONS 110). Framework free
// so it can be unit tested; LivePanels.tsx draws it.

// the Kola of the night at the team's place (slot: 1 or 2 on a two-place night; null: every table of the night),
// ascending
export function placeKola(rounds: {round_number?: number | null; location_slot?: number | null}[], slot: number | null): number[] {
  const at = rounds.filter((r) => slot == null || r.location_slot === slot);
  return Array.from(new Set(at.map((r) => r.round_number).filter((n): n is number => n != null))).sort((a, b) => a - b);
}

// A league night's Kolo as its pill names it: its place among the night's Kola at the team's place ("Kolo 2"), as the
// blue box counts them ("Kolo 2/3"); the round number the season gives it keeps counting from night to night
export function kolaLabel(kola: number[], roundNumber: number): string {
  const at = kola.indexOf(roundNumber);
  return `Kolo ${at >= 0 ? at + 1 : roundNumber}`;
}

// which pill opens: the latest Kolo with a table being played, else the latest Kolo, else the standings (fallback:
// -1 Ukupni poredak for a league, 0 Poredak for a tournament)
export function openPill(kola: number[], live: (n: number) => boolean, fallback: number): number {
  return [...kola].reverse().find(live) ?? kola[kola.length - 1] ?? fallback;
}

// a Kolo's tables, the player's own first, then by table number
export function mineFirst<T extends {mine: boolean; table: number}>(rows: T[]): T[] {
  return [...rows].sort((a, b) => Number(b.mine) - Number(a.mine) || a.table - b.table);
}

// the cue on a table: Započni or Nastavi igru only on the player's open table (Početna's one read of it, #85) while
// it isn't done; every other table opens its Pregled stola (null)
export function tableCue(openTable: {roundId: number} | null, row: {id: number; done: boolean; started: boolean}): "Započni igru" | "Nastavi igru" | null {
  if (!openTable || openTable.roundId !== row.id || row.done) return null;
  return row.started ? "Nastavi igru" : "Započni igru";
}

// the pill a swipe across the panel opens: leftwards (dx < 0) the next, rightwards the one before; null for a swipe
// shorter than 60 px, more up or down than sideways, or past either end (answer 5: a tap or a swipe switches)
export function swipeTo(keys: number[], open: number, dx: number, dy: number): number | null {
  if (Math.abs(dx) < 60 || Math.abs(dx) < 1.5 * Math.abs(dy)) return null;
  const i = keys.indexOf(open) + (dx < 0 ? 1 : -1);
  return i >= 0 && i < keys.length ? keys[i] : null;
}

// the Kolo a table on Početna's card says (DECISIONS 111): a league's comes with the table ("Kolo 1/3" of its place
// tonight); a tournament's is its Kolo of the tournament's Kolos ("Kolo 2/5"); none without a Kolo number
export function tableKolo(table: {kolo: [number, number] | null; roundNumber: number | null}, rounds: number): [number, number] | null {
  return table.kolo ?? (table.roundNumber ? [table.roundNumber, rounds] : null);
}

// what a standings line shows in front of its place (PocS3cU, PocS3bF): the top three as medal colours, or as
// trophies (Ukupni poredak), once a team has played; nothing before anyone has, or below the third place
export function placeMark(rank: number, anyPlayed: boolean, trophies: boolean): "trophy" | "medal" | null {
  if (!anyPlayed || rank > 3) return null;
  return trophies ? "trophy" : "medal";
}
