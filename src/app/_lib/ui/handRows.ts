// The scorepad's running view of a match's hands (Claude Design "Score pad", A3): what each team has with the hand
// counted, who won it and how far the leader is ahead after it.

export type RunningHand = {
  // both teams' totals with this hand counted
  total: [number, number];
  // the team with more points in this hand; null on a tie
  winner: 0 | 1 | null;
  // the team ahead after this hand; null when level
  leader: 0 | 1 | null;
  lead: number;
};

// rows in the order they were played
export function runningHands(rows: {left: number; right: number}[]): RunningHand[] {
  let sum1 = 0;
  let sum2 = 0;
  return rows.map((r) => {
    sum1 += r.left;
    sum2 += r.right;
    const diff = sum1 - sum2;
    return {
      total: [sum1, sum2],
      winner: r.left > r.right ? 0 : r.right > r.left ? 1 : null,
      leader: diff > 0 ? 0 : diff < 0 ? 1 : null,
      lead: Math.abs(diff),
    };
  });
}

// The order the scorepad's list shows the hands in: the newest at the top, the first hand at the bottom (the user,
// 7.12.: "da mi se prva partija prikaže ona koja se zadnja odigrala", on every scorepad). Each hand keeps its number
// and running view from the order played, so the top row of a 9-hand match is "9." with the match's totals.
export type ListedHand<R> = {row: R; number: number; running: RunningHand};

// rows in the order they were played
export function newestFirst<R extends {left: number; right: number}>(rows: R[]): ListedHand<R>[] {
  const running = runningHands(rows);
  return rows.map((row, i) => ({row, number: i + 1, running: running[i]})).reverse();
}

// Which hand the admin's scorepad brings into view of its hand list (issue 102), the ids in the order played:
// - a hand just corrected step by step: that hand;
// - the list just shown (the table opened, or back from entering a hand: seen null): the newest;
// - a hand that wasn't there before (Ručno, or another phone's, on the 15 s refresh): the newest;
// - otherwise null, and the list stays where the admin scrolled it.
export function handToShow(ids: number[], seen: number[] | null, corrected: number | null): number | null {
  if (ids.length === 0) return null;
  const newest = ids[ids.length - 1];
  if (corrected != null && ids.includes(corrected)) return corrected;
  if (seen == null) return newest;
  return ids.some((id) => !seen.includes(id)) ? newest : null;
}
