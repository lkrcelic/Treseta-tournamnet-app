import {eliminationSchedule, playoffSplit} from "@/app/_lib/tournamentFormat";
import {BYE_MATCH_POINTS} from "@/app/_lib/game/scoring";

// Šansa za playoff u Kako će teći (DECISIONS 161): for a team that drops out of Glavna after a Kolo and buys the
// repasaž, the chance that it reaches the playoff. An estimate, the same model as the hidden calculator
// (public/static/kalkulator-turnira-…html): every team equally strong, every game 50/50, and half of the teams that
// drop out buy the repasaž. The tournament is played many times with the app's rules:
// - Glavna drops by eliminationSchedule, the last by points and then difference (a point is a game won);
// - a team that buys plays Repasaž from the next Kolo and carries its points and difference; the teams that drop out
//   after the last Kolo come into Repasaž's standings without playing;
// - an odd Glavna plays its last team against Repasaž's first; the bye (BYE_MATCH_POINTS : 0 a game; Bela: 301 : 0) goes to the lowest team without
//   one, in Glavna while Repasaž is empty;
// - the playoff takes what is left in Glavna and the best of Repasaž (playoffSplit), fewer when fewer bought.

export const REPECHAGE_BUY_RATE = 0.5;

// a small seeded generator, so the same settings always show the same numbers
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// How many times the tournament is played: about 2 million team-Kolos, at least 600 and at most 3000 tournaments
export const chanceTrials = (teams: number, rounds: number) => Math.max(600, Math.min(3000, Math.round(2e6 / (teams * rounds))));

// By Kolo (index 0 is Kolo 1): the chance for a team that drops out after it and buys, null when nobody drops out then
export function repechagePlayoffChances(
  teams: number,
  rounds: number,
  playoffSize: number,
  matchesPerRound: number,
  {buyRate = REPECHAGE_BUY_RATE, trials = chanceTrials(teams, rounds), seed = 20261215}: {buyRate?: number; trials?: number; seed?: number} = {}
): (number | null)[] {
  const {rows} = eliminationSchedule(teams, rounds, playoffSize);
  const fromB = playoffSplit(playoffSize).fromB;
  const m = matchesPerRound;
  const rnd = mulberry32(seed);
  const pts = new Float64Array(teams);
  const dif = new Float64Array(teams);
  const pool = new Int8Array(teams); // 0 Glavna, 1 Repasaž, 2 out
  const bye = new Uint8Array(teams);
  const dropKolo = new Int16Array(teams);
  const bought = new Array<number>(rounds + 1).fill(0);
  const reached = new Array<number>(rounds + 1).fill(0);
  const cmp = (a: number, b: number) => pts[b] - pts[a] || dif[b] - dif[a];
  const play = (a: number, b: number) => {
    let d = 0;
    for (let g = 0; g < m; g++) {
      const margin = 20 + rnd() * 600;
      if (rnd() < 0.5) {
        pts[a]++;
        d += margin;
      } else {
        pts[b]++;
        d -= margin;
      }
    }
    dif[a] += d;
    dif[b] -= d;
  };
  const giveBye = (list: number[]) => {
    let at = list.length - 1;
    for (let q = list.length - 1; q >= 0; q--) {
      if (!bye[list[q]]) {
        at = q;
        break;
      }
    }
    const id = list.splice(at, 1)[0];
    bye[id] = 1;
    pts[id] += m;
    dif[id] += BYE_MATCH_POINTS * m;
  };
  const inPool = (p: number) => {
    const out: number[] = [];
    for (let i = 0; i < teams; i++) if (pool[i] === p) out.push(i);
    return out;
  };

  for (let t = 0; t < trials; t++) {
    pts.fill(0);
    dif.fill(0);
    pool.fill(0);
    bye.fill(0);
    dropKolo.fill(0);
    for (let k = 1; k <= rounds; k++) {
      const a = inPool(0);
      const b = inPool(1);
      if (k === 1) {
        for (let i = a.length - 1; i > 0; i--) {
          const j = Math.floor(rnd() * (i + 1));
          [a[i], a[j]] = [a[j], a[i]];
        }
      } else {
        a.sort(cmp);
        b.sort(cmp);
      }
      if (a.length % 2 === 1) {
        if (b.length) play(a.pop()!, b.shift()!);
        else giveBye(a);
      }
      if (b.length % 2 === 1) giveBye(b);
      for (let i = 0; i + 1 < a.length; i += 2) play(a[i], a[i + 1]);
      for (let i = 0; i + 1 < b.length; i += 2) play(b[i], b[i + 1]);
      const drops = rows[k - 1].drops;
      if (drops > 0) {
        const glavna = inPool(0).sort(cmp);
        for (let i = Math.max(0, glavna.length - drops); i < glavna.length; i++) {
          const id = glavna[i];
          dropKolo[id] = k;
          if (rnd() < buyRate) {
            pool[id] = 1;
            bought[k]++;
          } else pool[id] = 2;
        }
      }
    }
    const repasaz = inPool(1).sort(cmp);
    for (let i = 0; i < Math.min(fromB, repasaz.length); i++) reached[dropKolo[repasaz[i]]]++;
  }
  return rows.map((r) => (r.drops > 0 && bought[r.kolo] > 0 ? reached[r.kolo] / bought[r.kolo] : null));
}

// "32 %", "<1 %", ">99 %"
export function chanceLabel(p: number): string {
  const v = p * 100;
  if (v > 0 && v < 0.5) return "<1 %";
  if (v > 99.5 && v < 100) return ">99 %";
  return `${Math.round(v)} %`;
}
