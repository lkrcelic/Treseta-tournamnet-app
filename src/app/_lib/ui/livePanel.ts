// What Početna's "Poredak i kola" panel shows (status 3, REDESIGN_PLAN.md package 2b, DECISIONS 110). Framework free
// so it can be unit tested; LivePanels.tsx draws it.

// the Kola of the night at the team's place (slot: 1 or 2 on a two-place night; null: every table of the night),
// ascending
export function placeKola(rounds: {round_number?: number | null; location_slot?: number | null}[], slot: number | null): number[] {
  const at = rounds.filter((r) => slot == null || r.location_slot === slot);
  return Array.from(new Set(at.map((r) => r.round_number).filter((n): n is number => n != null))).sort((a, b) => a - b);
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
