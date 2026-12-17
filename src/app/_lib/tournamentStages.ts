import {isByeTeam} from "@/app/_lib/bye";
import {KoloPair, SwissTeam, swissPairs} from "@/app/_lib/matching/tournamentPairing";
import {opponentsOf, rankTeams, TableResult, TeamTotals, tournamentTotals} from "@/app/_lib/tournaments";
import {FormatSettings, playoffRounds, playoffSplit, spreadDrops, THIRD_PLACE} from "@/app/_lib/tournamentFormat";

// Švicarac + playoff while it is played (phase 2, DECISIONS 160; the rules in FORMAT_TURNIRA_PLAN.md §4, §5, §9, §10).
// - The Swiss Kolos are played in two standings, Glavna and Repasaž. Every team starts in Glavna. From the 2nd Kolo the
//   last teams of Glavna drop out after every Kolo, by eliminationSchedule. A team that drops out and pays (Platili
//   repasaž) plays in Repasaž from the next Kolo, with its points and difference from Glavna. Without a repasaž nobody
//   drops out: the Swiss is one standings, as a plain Švicarac.
// - A team that leaves Glavna (Odlazimo, Otišli) or is excluded counts as one of that Kolo's drops. When more or fewer
//   teams drop than the plan says (a tied pair on the line drops whole, more teams leave), the drops still to come are
//   made again from Glavna's size, by the same rule.
// - Who drops after a Kolo is counted from the standings until the next Kolo is published, which stores it (the
//   TournamentTeam's eliminated_kolo): until then a corrected result changes who drops.
// - The playoff's rounds are Kolos after the Swiss ones (Kolo rounds + 1 is the first), each table a match won by the
//   majority of its games. The last round has two tables: the final and the match for 3rd place.
// Framework free so it can be unit tested; the services and screens read the tournament through it.

export type StageTournament = Pick<FormatSettings, "format" | "playoff_size" | "repechage" | "playoff_best_of" | "third_place_best_of"> & {rounds: number};

const playoffSize = (t: Pick<StageTournament, "format" | "playoff_size">): number | null =>
  t.format === "SWISS_PLAYOFF" && t.playoff_size != null ? t.playoff_size : null;

// ---------- the Kolos and their names ----------

// The playoff's rounds (playoff 16: 1/8 finala, 1/4 finala, 1/2 finala, Finale), 0 for a plain Švicarac
export function playoffRoundCount(t: Pick<StageTournament, "format" | "playoff_size">): number {
  const size = playoffSize(t);
  return size == null ? 0 : playoffRounds(size).length;
}

// Every Kolo of the tournament: the Swiss ones (Broj kola), then the playoff's rounds
export function koloCount(t: Pick<StageTournament, "format" | "playoff_size" | "rounds">): number {
  return t.rounds + playoffRoundCount(t);
}

export type KoloStage =
  | {kind: "swiss"; kolo: number}
  // round: 0 for the playoff's first round; last: the round of the final and the match for 3rd place
  | {kind: "playoff"; kolo: number; round: number; name: string; bestOf: number; last: boolean};

export function koloStage(t: StageTournament, n: number): KoloStage {
  const size = playoffSize(t);
  const round = n - t.rounds - 1;
  const names = size == null ? [] : playoffRounds(size);
  if (round < 0 || round >= names.length) return {kind: "swiss", kolo: n};
  return {kind: "playoff", kolo: n, round, name: names[round], bestOf: t.playoff_best_of[round] ?? 1, last: round === names.length - 1};
}

// "Kolo 5", "1/4 finala", "Finale"
export function koloName(t: StageTournament, n: number): string {
  const s = koloStage(t, n);
  return s.kind === "swiss" ? `Kolo ${n}` : s.name;
}

// A Kolo's pill on the admin's computer (FD3): 1 … 9, then 1/8, 1/4, 1/2, F
export function koloPill(t: StageTournament, n: number): string {
  const s = koloStage(t, n);
  if (s.kind === "swiss") return String(n);
  return s.last ? "F" : s.name.replace(" finala", "");
}

// A playoff table's name and games: in the last round slot 1 is the final and slot 2 the match for 3rd place
export function playoffTable(t: StageTournament, n: number, slot: number): {name: string; bestOf: number} | null {
  const s = koloStage(t, n);
  if (s.kind === "swiss") return null;
  if (s.last && slot === 2) return {name: THIRD_PLACE, bestOf: t.third_place_best_of ?? 1};
  return {name: s.name, bestOf: s.bestOf};
}

// The Kolo after this one in words, for "Čekate …" (DECISIONS 174): "Kolo 4", "Finale"; after the last Swiss Kolo
// "playoff", since a team waiting there may not be in it (its first round is made from the standings, Playoff uskoro);
// null after the last
export function nextKoloName(t: StageTournament, kolo: number): string | null {
  if (kolo >= koloCount(t)) return null;
  return kolo === t.rounds && playoffRoundCount(t) > 0 ? "playoff" : koloName(t, kolo + 1);
}

// A table's Kolo and the Kolo after it in words, for the players' Jesu li … za stolom? (DECISIONS 174): "Kolo 3" and
// "Kolo 4", a playoff table "1/2 finala" and "Finale", the last round's "Finale" or "Za 3. mjesto" with nothing after
export function tableKoloNames(t: StageTournament, kolo: number, slot: number | null): {name: string; next: string | null} {
  const name = playoffTable(t, kolo, slot ?? 1)?.name ?? `Kolo ${kolo}`;
  return {name, next: nextKoloName(t, kolo)};
}

// ---------- a playoff match: won by the majority of its games ----------

// Games a team needs: 1 of 1, 2 of 3, 3 of 5
export const majority = (bestOf: number) => Math.floor(bestOf / 2) + 1;

// The side that has won the match (1 or 2), null while nobody has the majority
export function matchWinner(team1Wins: number, team2Wins: number, bestOf: number): 1 | 2 | null {
  const need = majority(bestOf);
  return team1Wins >= need ? 1 : team2Wins >= need ? 2 : null;
}

// Whether a table is over after a game: a Swiss table when all its games are played, a playoff table as soon as a
// team has the majority
export function tableOver(t: {played: number; matches: number; majority: boolean; team1Wins: number; team2Wins: number}): boolean {
  if (t.played >= t.matches) return true;
  return t.majority && matchWinner(t.team1Wins, t.team2Wins, t.matches) != null;
}

// ---------- Glavna, Repasaž and who drops out ----------

// The drops still to come, the next Kolo's first: size teams in Glavna now, kolosLeft Kolos after which teams drop
// (this one included), keep the teams Glavna ends with (the playoff's quarter)
export function dropPlan(size: number, kolosLeft: number, keep: number): number[] {
  return spreadDrops(Math.max(0, size - keep), kolosLeft);
}

// A team in a standings: place from 1; tie the same for teams level on everything the order looks at (points,
// difference and the head-to-head among the teams level on both), which only the name sets apart
export type StageRow = {id: number; name: string; totals: TeamTotals; place: number; tie: number};

export function rankStage(ids: number[], names: Map<number, string>, results: TableResult[]): StageRow[] {
  const totals = tournamentTotals(ids, results);
  const ranked = rankTeams(
    ids.map((id) => ({id, name: names.get(id) ?? "", totals: totals.get(id)!})),
    results
  );
  // the head-to-head of each group level on points and difference, as rankTeams counts it
  const mutual = new Map<number, TeamTotals>();
  for (let i = 0; i < ranked.length; ) {
    let j = i + 1;
    while (j < ranked.length && ranked[j].totals.points === ranked[i].totals.points && ranked[j].totals.difference === ranked[i].totals.difference) j++;
    const ids = ranked.slice(i, j).map((r) => r.id);
    const group = new Set(ids);
    const h2h = tournamentTotals(ids, results.filter((r) => group.has(r.team1Id) && group.has(r.team2Id)));
    for (const id of ids) mutual.set(id, h2h.get(id)!);
    i = j;
  }
  const key = (r: (typeof ranked)[number]) => {
    const m = mutual.get(r.id)!;
    return `${r.totals.points}:${r.totals.difference}:${m.points}:${m.difference}`;
  };
  let tie = 0;
  return ranked.map((r, i) => {
    if (i > 0 && key(r) !== key(ranked[i - 1])) tie++;
    return {id: r.id, name: r.name, totals: r.totals, place: i + 1, tie};
  });
}

// Who drops out of Glavna after a Kolo. ranked: Glavna's teams of that Kolo in standings order; gone: the ones that
// left or were excluded in it; planned: how many drop by the plan. The teams gone are among the drops, the rest come
// from the bottom. A level block across the line stays whole, unless that leaves Glavna odd: then it drops whole.
// After the last Kolo (lastKolo) Glavna plays no more, so the block always stays and the playoff takes it all from
// Glavna, Repasaž giving as many fewer (the user, 15.12.).
export function dropsAfter(ranked: Pick<StageRow, "id" | "tie">[], gone: number[], planned: number, lastKolo = false): number[] {
  const out = Array.from(new Set(gone));
  const rows = ranked.filter((r) => !out.includes(r.id));
  const fromStandings = Math.max(0, planned - out.length);
  const cut = rows.length - fromStandings; // the first row that drops
  if (fromStandings === 0) return out;
  if (cut <= 0) return [...out, ...rows.map((r) => r.id)];
  const tie = rows[cut - 1].tie;
  if (rows[cut].tie !== tie) return [...out, ...rows.slice(cut).map((r) => r.id)];
  let first = cut - 1;
  while (first > 0 && rows[first - 1].tie === tie) first--;
  let last = cut;
  while (last + 1 < rows.length && rows[last + 1].tie === tie) last++;
  const from = lastKolo || (last + 1) % 2 === 0 ? last + 1 : first;
  return [...out, ...rows.slice(from).map((r) => r.id)];
}

// A team of the tournament as the stages read it
export type StageEntry = {
  teamId: number;
  name: string;
  // dropped out of Glavna after this Kolo; stored when the next Kolo was published (null: not dropped, or not yet stored)
  eliminatedKolo: number | null;
  // Platili repasaž: plays in Repasaž from this Kolo
  repechageFrom: number | null;
  // the last Kolo the team played before it left or was excluded (null: still in)
  outAfter: number | null;
};

export type StageKolo = {
  kolo: number;
  // the teams that play this Kolo in Glavna and in Repasaž
  glavna: number[];
  repasaz: number[];
  // every table of it is played
  done: boolean;
  // how many drop after it by the plan (made again from Glavna's size after every Kolo)
  planned: number;
  // who drops after it: stored once the next Kolo is published (frozen), counted from the standings now until then
  drops: number[];
  frozen: boolean;
};

export type StageState = {
  // the Swiss Kolos published so far
  kolos: StageKolo[];
  // Glavna of the last Kolo published, in standings order, and those of it below the line (they drop after that Kolo)
  glavna: StageRow[];
  dropping: number[];
  // every team that dropped and paid, left out the ones that left since; in standings order
  repasaz: StageRow[];
  // how many teams the playoff takes from Glavna and from Repasaž
  fromGlavna: number;
  fromRepasaz: number;
  // dropped after a Kolo played to the end, not paid, not gone: Prijave's "Ispali bez repasaža"
  unpaid: number[];
  // every team that played Kolo 1, in the standings of all Swiss Kolos
  all: StageRow[];
  // who plays the next Swiss Kolo; null while the last one isn't played to the end, or when the Swiss is over
  next: {glavna: number[]; repasaz: number[]} | null;
  // the last published Swiss Kolo is the last one and is played to the end: the playoff can be made
  swissOver: boolean;
};

// Glavna and Repasaž from the tournament's published tables (results: every published table, the playoff's too) and
// the last Kolo published
export function stageState(t: StageTournament, entries: StageEntry[], results: TableResult[], published: number): StageState {
  const swiss = results.filter((r) => r.kolo >= 1 && r.kolo <= t.rounds);
  const names = new Map(entries.map((e) => [e.teamId, e.name]));
  const byId = new Map(entries.map((e) => [e.teamId, e]));
  const outAfter = (id: number) => byId.get(id)?.outAfter ?? null;
  const playsIn = (id: number, k: number) => {
    const o = outAfter(id);
    return o == null || o >= k;
  };
  const size = playoffSize(t) ?? 0;
  const keep = t.repechage ? playoffSplit(size).fromA : 0;
  const last = Math.min(published, t.rounds);

  const started = Array.from(new Set(swiss.filter((r) => r.kolo === 1).flatMap((r) => [r.team1Id, r.team2Id]).filter((id) => !isByeTeam(id))));
  const dropped = new Map<number, number>();
  // a payment counts for a team that dropped before the Kolo it pays for
  const paidFrom = (id: number): number | null => {
    const from = byId.get(id)?.repechageFrom ?? null;
    const after = dropped.get(id);
    return from != null && after != null && from > after ? from : null;
  };

  const kolos: StageKolo[] = [];
  let glavna = started;
  for (let k = 1; k <= last; k++) {
    const inGlavna = glavna.filter((id) => playsIn(id, k));
    const inRepasaz = Array.from(dropped.keys()).filter((id) => {
      const from = paidFrom(id);
      return from != null && from <= k && playsIn(id, k);
    });
    const tables = swiss.filter((r) => r.kolo === k);
    const done = tables.length > 0 && tables.every((r) => !r.open);
    const frozen = published > k;
    const gone = inGlavna.filter((id) => outAfter(id) === k);
    const planned = t.repechage && k >= 2 ? (dropPlan(inGlavna.length, t.rounds - k + 1, keep)[0] ?? 0) : 0;
    let drops: number[];
    if (!t.repechage) drops = gone;
    else if (frozen) drops = entries.filter((e) => e.eliminatedKolo === k).map((e) => e.teamId);
    else drops = dropsAfter(rankStage(inGlavna, names, swiss), gone, planned, k === t.rounds);
    for (const id of drops) dropped.set(id, k);
    kolos.push({kolo: k, glavna: inGlavna, repasaz: inRepasaz, done, planned, drops, frozen});
    const out = new Set(drops);
    glavna = inGlavna.filter((id) => !out.has(id));
  }

  const now = kolos[kolos.length - 1];
  const glavnaNow = now ? rankStage(now.glavna, names, swiss) : [];
  const dropping = now ? now.drops : [];
  const repasazIds = Array.from(dropped.keys()).filter((id) => paidFrom(id) != null && outAfter(id) == null);
  const doneDrops = new Set(kolos.filter((k) => k.done).flatMap((k) => k.drops));
  const unpaid = Array.from(dropped.keys()).filter((id) => doneDrops.has(id) && paidFrom(id) == null && outAfter(id) == null);
  const swissOver = now != null && now.kolo === t.rounds && now.done;
  // without a repasaž the playoff takes its teams from the one standings; with one, Glavna gives its quarter (what is
  // left of it once the Swiss is over)
  const fromGlavna = !t.repechage || swissOver ? Math.min(size, glavna.length) : keep;
  const next =
    now != null && now.done && now.kolo < t.rounds
      ? {
          glavna,
          repasaz: Array.from(dropped.keys()).filter((id) => {
            const from = paidFrom(id);
            return from != null && from <= now.kolo + 1 && playsIn(id, now.kolo + 1);
          }),
        }
      : null;
  return {
    kolos,
    glavna: glavnaNow,
    dropping,
    repasaz: rankStage(repasazIds, names, swiss),
    fromGlavna,
    fromRepasaz: t.repechage ? Math.max(0, size - fromGlavna) : 0,
    unpaid,
    all: rankStage(started, names, swiss),
    next,
    swissOver,
  };
}

// What a team is in now, for Prijave's line under its name: "Glavna", "Ispali nakon Kola 4" (dropped; final once the
// Kolo is played to the end), "Repasaž od Kola 5", or gone (left or excluded)
export type TeamStage =
  | {kind: "glavna"}
  | {kind: "dropped"; after: number; final: boolean}
  | {kind: "repasaz"; from: number; locked: boolean}
  | {kind: "gone"};

export function teamStage(state: StageState, entry: StageEntry, published: number): TeamStage | null {
  if (entry.outAfter != null) return {kind: "gone"};
  const k = state.kolos.find((x) => x.drops.includes(entry.teamId));
  if (k) {
    const from = entry.repechageFrom;
    if (from != null && from > k.kolo) return {kind: "repasaz", from, locked: from <= published};
    return {kind: "dropped", after: k.kolo, final: k.done};
  }
  return state.kolos.length > 0 && state.kolos[0].glavna.includes(entry.teamId) ? {kind: "glavna"} : null;
}

// Prijave's Repasaž switch: "off" while the team is in Glavna (or dropping out of a Kolo still played), "open" once it
// dropped out of a Kolo played to the end, "locked" once the Kolo it plays in Repasaž from is published
export function repechageSwitch(stage: TeamStage | null): "off" | "open" | "locked" {
  if (stage == null) return "off";
  if (stage.kind === "repasaz") return stage.locked ? "locked" : "open";
  if (stage.kind === "dropped") return stage.final ? "open" : "off";
  return "off";
}

// ---------- the Swiss Kolo's pairs with two standings ----------

// The SwissTeams of a standings, with every opponent of every Swiss table so far (the bye's too)
export function swissTeamsOf(rows: StageRow[], results: TableResult[]): SwissTeam[] {
  const opponents = opponentsOf(results);
  return rows.map((r) => ({id: r.id, points: r.totals.points, difference: r.totals.difference, opponents: opponents.get(r.id) ?? []}));
}

// A Kolo's pairs from Glavna and Repasaž, each in standings order. Each is paired by itself as a Swiss. With Glavna odd
// and anyone in Repasaž, Glavna's last team plays Repasaž's best one it hasn't met (Repasaž's first if it met them
// all), so Glavna never gets a bye; Glavna odd with nobody in Repasaž gives the bye in Glavna, an odd Repasaž gives it
// in Repasaž. Tables in this order: Glavna, the table of both, Repasaž, the bye last.
export function stageKoloPairs(glavna: SwissTeam[], repasaz: SwissTeam[]): {pairs: KoloPair[]; repeats: KoloPair[]; mixed: KoloPair | null} {
  let g = glavna;
  let r = repasaz;
  let mixed: KoloPair | null = null;
  let mixedRepeat = false;
  if (g.length % 2 === 1 && r.length > 0) {
    const lowest = g[g.length - 1];
    const partner = r.find((x) => !lowest.opponents.includes(x.id)) ?? r[0];
    mixed = [lowest.id, partner.id];
    mixedRepeat = lowest.opponents.includes(partner.id);
    g = g.slice(0, -1);
    r = r.filter((x) => x !== partner);
  }
  const gp = swissPairs(g);
  const rp = swissPairs(r);
  const isBye = (p: KoloPair) => isByeTeam(p[1]);
  return {
    pairs: [...gp.pairs.filter((p) => !isBye(p)), ...(mixed ? [mixed] : []), ...rp.pairs.filter((p) => !isBye(p)), ...gp.pairs.filter(isBye), ...rp.pairs.filter(isBye)],
    repeats: [...gp.repeats, ...(mixed && mixedRepeat ? [mixed] : []), ...rp.repeats],
    mixed,
  };
}

// ---------- the playoff ----------

// The playoff's seeds, best first: Glavna's teams left after the last Kolo (in Glavna's order), then Repasaž's best
// to fill the playoff; without a repasaž the first teams of the Swiss. Fewer teams than the playoff's size leave the
// last places empty: the best seeds get a free pass. null until the Swiss is played to the end.
export function playoffSeeds(t: StageTournament, state: StageState): number[] | null {
  const size = playoffSize(t);
  if (size == null || !state.swissOver) return null;
  const out = new Set(state.dropping);
  const glavna = state.glavna.filter((r) => !out.has(r.id)).map((r) => r.id);
  return [...glavna, ...state.repasaz.map((r) => r.id)].slice(0, size);
}

// The seeds in the playoff's places, top to bottom, so 1 and 2 can only meet in the final and every round's best
// seed plays its worst one: 16 -> 1, 16, 9, 8, 5, 12, 13, 4, 3, 14, 11, 6, 7, 10, 15, 2 (tables 1–16, 8–9, 5–12, 4–13…)
export function bracketOrder(size: number): number[] {
  let order = [1, 2];
  while (order.length < size) {
    const n = order.length * 2;
    order = order.flatMap((s, i) => (i % 2 === 0 ? [s, n + 1 - s] : [n + 1 - s, s]));
  }
  return order.slice(0, Math.max(size, 0));
}

// A playoff table: its place in the round (slot 1 at the top) and its teams, the better seed first; null is an empty
// place (no team for that seed): one empty place is a free pass, two make no table
export type PlayoffPair = {slot: number; team1: number | null; team2: number | null};

export function firstPlayoffPairs(seeds: number[], size: number): PlayoffPair[] {
  const order = bracketOrder(size);
  const pairs: PlayoffPair[] = [];
  for (let i = 0; i + 1 < order.length; i += 2) {
    const [a, b] = [Math.min(order[i], order[i + 1]), Math.max(order[i], order[i + 1])];
    pairs.push({slot: i / 2 + 1, team1: seeds[a - 1] ?? null, team2: seeds[b - 1] ?? null});
  }
  return pairs;
}

// A played playoff table: who won it and who lost (null for a free pass's missing side, or an empty place)
export type PlayoffResult = {slot: number; winner: number | null; loser: number | null};

// The next round from the one played (slots: its number of places): the winners of places 2i−1 and 2i meet in place
// i. Into the final round (from the semi-finals) the losers come too, in place 2: the match for 3rd place. seed
// (optional): a team's seed, so the better one is team1.
export function nextPlayoffPairs(played: PlayoffResult[], slots: number, seed?: Map<number, number>): PlayoffPair[] {
  const at = (slot: number) => played.find((p) => p.slot === slot) ?? {slot, winner: null, loser: null};
  const ordered = (a: number | null, b: number | null): [number | null, number | null] => {
    if (a == null) return [b, null];
    if (b == null || !seed) return [a, b];
    return (seed.get(a) ?? Infinity) <= (seed.get(b) ?? Infinity) ? [a, b] : [b, a];
  };
  const pairs: PlayoffPair[] = [];
  for (let i = 1; i <= slots / 2; i++) {
    const [team1, team2] = ordered(at(2 * i - 1).winner, at(2 * i).winner);
    pairs.push({slot: i, team1, team2});
  }
  if (slots === 2) {
    const [team1, team2] = ordered(at(1).loser, at(2).loser);
    pairs.push({slot: 2, team1, team2});
  }
  return pairs;
}

// A playoff table as the final standings read it
// absent: its teams that didn't play it (Nedolazak: the team that didn't come; a skipped table: both)
export type PlayoffTable = {kolo: number; slot: number; team1: number | null; team2: number | null; winner: number | null; absent?: number[]};

const realTeam = (id: number | null): id is number => id != null && !isByeTeam(id);

// The tournament's final standings once the final and the match for 3rd place are played (null before): 1st and 2nd
// from the final, 3rd and 4th from the match for 3rd place, then the teams out in each round before the semi-finals,
// the later round first and by seed within it, then the rest in their order (Repasaž, then the teams that dropped
// without one, the later first: DECISIONS 160).
// A finalist is 2nd unless it won the final, also when it didn't come to the final or was out of the tournament before
// it (the user, 17.12.: "ako ode finalist ostaje drugi"). Before the last round a team that didn't play its table (the
// tables' `absent`) never ranks above a team that played that round: the 1/4 finala's losers at the table come before
// it, and a team not seated in a round (out of the tournament before it) is placed with the round before. A team that
// played its table and went home afterwards keeps its place (DECISIONS 174).
export function finalPlaces(t: StageTournament, tables: PlayoffTable[], seeds: number[], rest: number[]): number[] | null {
  const rounds = playoffRoundCount(t);
  if (rounds === 0) return null;
  const lastKolo = t.rounds + rounds;
  const at = (kolo: number, slot: number) => tables.find((x) => x.kolo === kolo && x.slot === slot);
  const final = at(lastKolo, 1);
  const third = at(lastKolo, 2);
  const settled = (x: PlayoffTable | undefined) => x != null && (x.winner != null || [x.team1, x.team2].filter(realTeam).length < 2);
  if (!settled(final) || (third && !settled(third))) return null;
  const winnerOf = (x: PlayoffTable) => {
    const teams = [x.team1, x.team2].filter(realTeam);
    return x.winner ?? (teams.length === 1 ? teams[0] : null);
  };
  const sides = (x: PlayoffTable | undefined): number[] => {
    if (!x) return [];
    const teams = [x.team1, x.team2].filter(realTeam);
    const winner = winnerOf(x);
    return winner == null ? teams : [winner, ...teams.filter((id) => id !== winner)];
  };
  // the finalists are the 1/2 finala's winners: one not seated at the final (out of the tournament before it, the
  // other's free pass) is 2nd all the same
  const finalists = tables.filter((x) => x.kolo === lastKolo - 1).map(winnerOf);
  const finalSides = sides(final);
  const unseated = finalists.filter((id): id is number => id != null && realTeam(id) && !finalSides.includes(id));
  const order: number[] = [...finalSides, ...unseated, ...sides(third)];
  // the teams that didn't play last, keeping the order (Array.sort is stable)
  const absent = new Set(tables.flatMap((x) => x.absent ?? []));
  const outLast = (ids: number[]) => [...ids].sort((a, b) => Number(absent.has(a)) - Number(absent.has(b)));
  const seedOf = (id: number) => {
    const i = seeds.indexOf(id);
    return i < 0 ? Infinity : i;
  };
  // then each round before the last, the later first, by seed: its teams not placed yet. The semi-finals' losers are
  // in the match for 3rd place already, unless one was out of the tournament before it (DECISIONS 174); a round before
  // gives its losers, and both teams of a table skipped. Every team of the playoff gets a place.
  const placed = new Set(order);
  for (let kolo = lastKolo - 1; kolo > t.rounds; kolo--) {
    const left = tables
      .filter((x) => x.kolo === kolo)
      .flatMap((x) => [x.team1, x.team2].filter((id): id is number => realTeam(id) && !placed.has(id)));
    const sorted = outLast(Array.from(new Set(left)).sort((a, b) => seedOf(a) - seedOf(b)));
    order.push(...sorted);
    for (const id of sorted) placed.add(id);
  }
  return [...order, ...rest.filter((id) => !placed.has(id))];
}

// The teams out of the playoff in the final standings' order: Repasaž by its standings, then the teams that dropped
// out of Glavna without one (the later the higher, then by the standings of all Swiss Kolos), then the teams that left;
// without a repasaž the Swiss standings.
export function restOrder(state: StageState, seeds: number[], entries: StageEntry[]): number[] {
  const inPlayoff = new Set(seeds);
  const place = new Map(state.all.map((r) => [r.id, r.place]));
  const droppedAfter = new Map(state.kolos.flatMap((k) => k.drops.map((id) => [id, k.kolo] as const)));
  const gone = new Set(entries.filter((e) => e.outAfter != null).map((e) => e.teamId));
  const repasaz = state.repasaz.map((r) => r.id).filter((id) => !inPlayoff.has(id));
  const placed = new Set(repasaz);
  const others = state.all
    .map((r) => r.id)
    .filter((id) => !inPlayoff.has(id) && !placed.has(id))
    .sort(
      (a, b) =>
        Number(gone.has(a)) - Number(gone.has(b)) ||
        (droppedAfter.get(b) ?? Infinity) - (droppedAfter.get(a) ?? Infinity) ||
        (place.get(a) ?? Infinity) - (place.get(b) ?? Infinity)
    );
  return [...repasaz, ...others];
}

// ---------- the next Kolo's tables ----------

// The games a team needs to win a table: a playoff table's majority, every game of a Swiss table. A table with the bye
// is won at once by as many (DECISIONS 168).
export const tableWinGames = (t: {matches: number; majority: boolean}) => (t.majority ? majority(t.matches) : t.matches);

// A table of the next Kolo as the service makes it: team2 may be the bye; slot only in the playoff
export type PlannedTable = {team1: number; team2: number; slot: number | null; matches: number; majority: boolean};

// A playoff table as the next round reads it (the bye's table too)
export type PlayedPlayoffTable = {slot: number; team1: number; team2: number; team1Wins: number; team2Wins: number; matches: number};

// Who went on from a playoff table: the team with the majority, the real team of a free pass, nobody from a table
// skipped (both teams out) or not decided
export function playoffWinnerOf(x: PlayedPlayoffTable): number | null {
  if (isByeTeam(x.team1)) return isByeTeam(x.team2) ? null : x.team2;
  if (isByeTeam(x.team2)) return x.team1;
  const w = matchWinner(x.team1Wins, x.team2Wins, x.matches);
  return w === 1 ? x.team1 : w === 2 ? x.team2 : null;
}

// The playoff's seed of every team, from its first round's places (bracketOrder): team1 of a place is its better seed
export function seedsOfFirstRound(tables: Pick<PlayedPlayoffTable, "slot" | "team1" | "team2">[], size: number): Map<number, number> {
  const order = bracketOrder(size);
  const seeds = new Map<number, number>();
  for (const x of tables) {
    const a = order[2 * x.slot - 2];
    const b = order[2 * x.slot - 1];
    if (a == null || b == null) continue;
    if (!isByeTeam(x.team1)) seeds.set(x.team1, Math.min(a, b));
    if (!isByeTeam(x.team2)) seeds.set(x.team2, Math.max(a, b));
  }
  return seeds;
}

// A round's pairs as tables: a missing side is the bye (a free pass), two missing sides make no table
function playoffTablesOf(t: StageTournament, kolo: number, pairs: PlayoffPair[], bye: number): PlannedTable[] {
  return pairs.flatMap((p) => {
    const teams = [p.team1, p.team2].filter((id): id is number => id != null);
    if (teams.length === 0) return [];
    const table = playoffTable(t, kolo, p.slot)!;
    return [{team1: teams[0], team2: teams[1] ?? bye, slot: p.slot, matches: table.bestOf, majority: true}];
  });
}

// The playoff's first round (Kolo rounds + 1) from the seeds
export function firstPlayoffTables(t: StageTournament, seeds: number[], bye: number): PlannedTable[] {
  const size = playoffSize(t);
  if (size == null) return [];
  return playoffTablesOf(t, t.rounds + 1, firstPlayoffPairs(seeds, size), bye);
}

// A later round (kolo) from the round before it, played to the end; seeds: the first round's (seedsOfFirstRound), so
// the better seed is team1. null while a table of the round before has no winner and isn't a skipped one. out: the
// teams out of the tournament (a no-show, Isključi): not seated, so the team they would meet goes on alone, as a free
// pass (a 1/2 finala's no-show doesn't play for 3rd place; DECISIONS 174).
export function nextPlayoffTables(
  t: StageTournament,
  kolo: number,
  before: (PlayedPlayoffTable & {decided: boolean})[],
  seeds: Map<number, number>,
  bye: number,
  out: ReadonlySet<number> = new Set()
): PlannedTable[] | null {
  const size = playoffSize(t);
  const stage = koloStage(t, kolo);
  if (size == null || stage.kind !== "playoff" || stage.round === 0) return null;
  if (before.some((x) => !x.decided)) return null;
  const slots = size / 2 ** stage.round;
  const on = (id: number | null) => (id == null || out.has(id) ? null : id);
  const played: PlayoffResult[] = before.map((x) => {
    const winner = playoffWinnerOf(x);
    const real = [x.team1, x.team2].filter((id) => !isByeTeam(id));
    return {slot: x.slot, winner: on(winner), loser: winner == null ? null : on(real.find((id) => id !== winner) ?? null)};
  });
  return playoffTablesOf(t, kolo, nextPlayoffPairs(played, slots, seeds), bye);
}

// The next Swiss Kolo's tables from Glavna and Repasaž (StageState.next), each in its standings order
export function nextSwissTables(t: StageTournament & {matches_per_round: number}, entries: StageEntry[], results: TableResult[], next: {glavna: number[]; repasaz: number[]}): {tables: PlannedTable[]; repeats: KoloPair[]; mixed: KoloPair | null} {
  const swiss = results.filter((r) => r.kolo >= 1 && r.kolo <= t.rounds);
  const names = new Map(entries.map((e) => [e.teamId, e.name]));
  const glavna = swissTeamsOf(rankStage(next.glavna, names, swiss), swiss);
  const repasaz = swissTeamsOf(rankStage(next.repasaz, names, swiss), swiss);
  const {pairs, repeats, mixed} = stageKoloPairs(glavna, repasaz);
  return {tables: pairs.map(([a, b]) => ({team1: a, team2: b, slot: null, matches: t.matches_per_round, majority: false})), repeats, mixed};
}
