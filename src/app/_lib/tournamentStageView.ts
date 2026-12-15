import {isByeTeam} from "@/app/_lib/bye";
import {TableResult} from "@/app/_lib/tournaments";
import {playoffSplit} from "@/app/_lib/tournamentFormat";
import {
  dropPlan,
  finalPlaces,
  koloCount,
  koloName,
  koloPill,
  koloStage,
  PlayedPlayoffTable,
  playoffWinnerOf,
  repechageSwitch,
  playoffSeeds,
  restOrder,
  seedsOfFirstRound,
  StageEntry,
  StageRow,
  stageState,
  StageState,
  StageTournament,
  teamStage,
} from "@/app/_lib/tournamentStages";

// Švicarac + playoff as the screens show it (phase 2, packages 3 and 4; DECISIONS 169): every Kolo with its name and
// how many drop after it, Glavna and Repasaž with their lines, what each team is in (Prijave's line and its Repasaž
// switch), the teams that dropped without a repasaž, and the final standings. Built from the same facts as the
// services (tournamentStages.ts); framework free so it can be unit tested.

// A team's entry as the snapshot has it
export type StageEntryRow = {teamId: number; name: string; eliminatedKolo: number | null; repechageFrom: number | null};

// A published table as the stages read it (slot: the playoff's place, null for a Swiss table)
// absent: its teams that didn't play it (absentOf)
export type StageTableRow = TableResult & {slot: number | null; absent?: number[]};

// The teams of a table that didn't play it: Nedolazak's team that didn't come (it lost by the majority), both of a
// skipped table; none of a table played or still open (DECISIONS 174)
export function absentOf(x: {attendance: string | null; open: boolean; team1Id: number; team2Id: number; team1Wins: number; team2Wins: number}): number[] {
  if (x.attendance === "SKIPPED") return [x.team1Id, x.team2Id];
  if (x.attendance !== "NO_SHOW" || x.open || x.team1Wins === x.team2Wins) return [];
  return [x.team1Wins < x.team2Wins ? x.team1Id : x.team2Id];
}

// The teams as the stages read them: a team that doesn't play now (playing: the teams the next Kolo is made from) left
// after the last Swiss Kolo it has a published table in (0: none)
export function stageEntriesOf(rows: StageEntryRow[], tables: Pick<TableResult, "kolo" | "team1Id" | "team2Id">[], playing: number[], swissKolos: number): StageEntry[] {
  const now = new Set(playing);
  const lastTable = new Map<number, number>();
  for (const r of tables) {
    if (r.kolo < 1 || r.kolo > swissKolos) continue;
    for (const id of [r.team1Id, r.team2Id]) lastTable.set(id, Math.max(lastTable.get(id) ?? 0, r.kolo));
  }
  return rows.map((e) => ({
    teamId: e.teamId,
    name: e.name,
    eliminatedKolo: e.eliminatedKolo,
    repechageFrom: e.repechageFrom,
    outAfter: now.has(e.teamId) ? null : lastTable.get(e.teamId) ?? 0,
  }));
}

export type StageKoloInfo = {
  number: number;
  // "Kolo 5", "1/4 finala", "Finale"; the pill on the computer: 5, 1/4, F
  name: string;
  pill: string;
  playoff: boolean;
  // a Swiss Kolo with a repasaž: how many drop out of Glavna after it (the standings now for a Kolo published, the
  // plan for one to come; null: none drop after it, as after Kolo 1); dropped: the Kolo is played to the end
  // ("ispalo 6"), else "ispada 6"
  drops: number | null;
  dropped: boolean;
  // the last Swiss Kolo with a repasaž: how many stay in Glavna ("u Glavnoj ostaju 4")
  keep: number | null;
  // a playoff round: its tables (made: as many as it has, else the bracket's) and the games of its matches; the last
  // round's match for 3rd place has its own (null: the round has none)
  tables: number | null;
  bestOf: number | null;
  thirdBestOf: number | null;
};

export type StageTeamInfo = {
  teamId: number;
  // Glavna; dropped out after Kolo `after`; Repasaž from Kolo `from`; gone (left or excluded) after Kolo `after`;
  // null: not in the tournament's Kolos (yet)
  stage: "glavna" | "dropped" | "repasaz" | "gone" | null;
  after: number | null;
  from: number | null;
  // Prijave's Repasaž switch
  repechage: "off" | "open" | "locked";
  // the playoff's seed (1 the best), null outside it or before it is made
  seed: number | null;
  // dropped or gone: the Kolo it went out after is played to the end, so it is out (while that Kolo is played a team
  // under the line is only dropping by the standings now, and still plays); false for the rest
  final: boolean;
};

export type StageView = {
  koloCount: number;
  // the Swiss Kolos (Broj kola) and the last Kolo published
  swissKolos: number;
  published: number;
  kolos: StageKoloInfo[];
  // Glavna of the last Swiss Kolo published, in standings order; dropLine: the index of its first row that drops from
  // the standings (the line goes above it; null: none drops), droppingAfter: the Kolo they drop after
  glavna: StageRow[];
  dropLine: number | null;
  droppingAfter: number | null;
  // every team in Repasaž (paid), in standings order; the first playoffLine of them go to the playoff
  repasaz: StageRow[];
  playoffLine: number;
  fromGlavna: number;
  swissOver: boolean;
  teams: StageTeamInfo[];
  // dropped after a Kolo played to the end, not paid, not gone: Ispali, bez repasaža (the later first, then by place)
  unpaid: {teamId: number; after: number; row: StageRow | null}[];
  // the tournament's final standings once the final is played (team ids, 1st first), null before
  finalPlaces: number[] | null;
  // the teams the next Kolo seats when it is a Swiss Kolo or the playoff's first round (its draft must seat just
  // them, or it is stale); null when it can't be made yet or is a later playoff round (its pairs follow the results)
  nextSeats: number[] | null;
};

const real = (id: number) => !isByeTeam(id);

export function stageView(t: StageTournament & {matches_per_round: number}, entries: StageEntry[], tables: StageTableRow[], published: number, startTeams: number): StageView {
  const state: StageState = stageState(t, entries, tables, published);
  const count = koloCount(t);
  const size = t.playoff_size ?? 0;
  const keep = t.repechage ? playoffSplit(size).fromA : 0;
  const lastSwiss = state.kolos[state.kolos.length - 1];

  // the drops still to come, by the plan from Glavna's size after the last Swiss Kolo published (before Kolo 1: the
  // teams that will play it)
  const future = new Map<number, number>();
  if (t.repechage) {
    const from = lastSwiss ? lastSwiss.kolo + 1 : 1;
    const size = lastSwiss ? lastSwiss.glavna.length - lastSwiss.drops.length : startTeams;
    const plan = from === 1 ? [0, ...dropPlan(size, t.rounds - 1, keep)] : dropPlan(size, t.rounds - from + 1, keep);
    plan.forEach((d, i) => future.set(from + i, d));
  }

  const played = (kolo: number) => tables.filter((x) => x.kolo === kolo);
  const kolos: StageKoloInfo[] = Array.from({length: count}, (_, i) => {
    const n = i + 1;
    const stage = koloStage(t, n);
    const base = {number: n, name: koloName(t, n), pill: koloPill(t, n)};
    if (stage.kind === "swiss") {
      const k = state.kolos.find((x) => x.kolo === n);
      const drops = !t.repechage ? null : k ? k.drops.length : future.get(n) ?? 0;
      return {
        ...base,
        playoff: false,
        drops: drops === 0 ? null : drops,
        dropped: k?.done ?? false,
        keep: t.repechage && n === t.rounds ? (state.swissOver ? state.fromGlavna : keep) : null,
        tables: null,
        bestOf: null,
        thirdBestOf: null,
      };
    }
    const made = played(n).length;
    const third = stage.last && size >= 4;
    return {
      ...base,
      playoff: true,
      drops: null,
      dropped: false,
      keep: null,
      tables: made > 0 ? made : size / 2 ** (stage.round + 1) + (third ? 1 : 0),
      bestOf: stage.bestOf,
      thirdBestOf: third ? t.third_place_best_of ?? 1 : null,
    };
  });

  // the playoff's seeds from its first round's places
  const playoffTables = (kolo: number): PlayedPlayoffTable[] =>
    played(kolo)
      .filter((x) => x.slot != null)
      .map((x) => ({slot: x.slot!, team1: x.team1Id, team2: x.team2Id, team1Wins: x.team1Wins, team2Wins: x.team2Wins, matches: x.matches}));
  const seedMap = size > 0 ? seedsOfFirstRound(playoffTables(t.rounds + 1), size) : new Map<number, number>();

  const byId = new Map(entries.map((e) => [e.teamId, e]));
  // a Kolo is over once played to the end, or once a later one is out
  const koloOver = (k: number) => published > k || !!state.kolos.find((x) => x.kolo === k)?.done;
  const teams: StageTeamInfo[] = entries.map((e) => {
    const s = teamStage(state, e, published);
    const info = {teamId: e.teamId, repechage: repechageSwitch(s), seed: seedMap.get(e.teamId) ?? null, final: false};
    if (s == null) return {...info, stage: null, after: null, from: null};
    if (s.kind === "gone") return {...info, stage: "gone", after: e.outAfter, from: null, final: e.outAfter == null || koloOver(e.outAfter)};
    if (s.kind === "dropped") return {...info, stage: "dropped", after: s.after, from: null, final: s.final || koloOver(s.after)};
    if (s.kind === "repasaz") return {...info, stage: "repasaz", after: null, from: s.from};
    return {...info, stage: "glavna", after: null, from: null};
  });
  // once the playoff is out no switch is open (setRepechage refuses)
  const playoffOut = published > t.rounds;
  if (playoffOut) for (const x of teams) if (x.repechage === "open") x.repechage = "off";

  // the line: above the first row that drops by the standings (a team gone is among the drops wherever it stands)
  const dropping = new Set(state.dropping);
  const dropLine = t.repechage ? state.glavna.findIndex((r) => dropping.has(r.id) && byId.get(r.id)?.outAfter == null) : -1;

  const place = new Map(state.all.map((r) => [r.id, r]));
  const droppedAfter = new Map(state.kolos.flatMap((k) => k.drops.map((id) => [id, k.kolo] as const)));
  const unpaid = state.unpaid
    .map((id) => ({teamId: id, after: droppedAfter.get(id) ?? 0, row: place.get(id) ?? null}))
    .sort((a, b) => b.after - a.after || (a.row?.place ?? Infinity) - (b.row?.place ?? Infinity));

  // the final standings: the playoff's tables with their winners, the seeds in order, and the rest
  const seeds = Array.from(seedMap.entries())
    .sort((a, b) => a[1] - b[1])
    .map(([id]) => id);
  const allPlayoff = tables
    .filter((x) => x.slot != null && x.kolo > t.rounds)
    .map((x) => {
      const won = x.open ? null : playoffWinnerOf({slot: x.slot!, team1: x.team1Id, team2: x.team2Id, team1Wins: x.team1Wins, team2Wins: x.team2Wins, matches: x.matches});
      return {kolo: x.kolo, slot: x.slot!, team1: real(x.team1Id) ? x.team1Id : null, team2: real(x.team2Id) ? x.team2Id : null, winner: won, absent: x.absent};
    });
  const places = size > 0 && seeds.length > 0 ? finalPlaces(t, allPlayoff, seeds, restOrder(state, seeds, entries)) : null;

  return {
    koloCount: count,
    swissKolos: t.rounds,
    published,
    kolos,
    glavna: state.glavna,
    dropLine: dropLine >= 0 ? dropLine : null,
    droppingAfter: dropLine >= 0 && lastSwiss ? lastSwiss.kolo : null,
    repasaz: state.repasaz,
    playoffLine: state.fromRepasaz,
    fromGlavna: state.fromGlavna,
    swissOver: state.swissOver,
    teams,
    unpaid,
    finalPlaces: places,
    nextSeats: nextSeatsOf(t, state, published, count),
  };
}

function nextSeatsOf(t: StageTournament, state: StageState, published: number, count: number): number[] | null {
  const next = published + 1;
  if (next < 2 || next > count) return null;
  const k = koloStage(t, next);
  if (k.kind === "swiss") return state.next ? [...state.next.glavna, ...state.next.repasaz] : null;
  return k.round === 0 ? playoffSeeds(t, state) : null;
}

// §11 B3: while the tournament is played, the players' standings leave out the teams out of it without a repasaž
// (dropped, or gone from Glavna) once the Kolo they went out after is over; a team under the line of the Kolo being
// played still plays and stays (DECISIONS 170). Once the final standings are in, every team has its place again (§11 D)
export function hiddenFromPlayers(v: Pick<StageView, "teams" | "finalPlaces">): Set<number> {
  if (v.finalPlaces) return new Set();
  return new Set(v.teams.filter((x) => (x.stage === "dropped" || x.stage === "gone") && x.final).map((x) => x.teamId));
}

// The stage as the players get it (§11 B3): Glavna without those teams (the viewer's own team stays) and the line
// moved with it, so it may close the list ("Ispali nakon Kola 2 · 4 ekipe" with nobody under it), and `teams` without
// them. A dropped team's place in Glavna when it dropped (Ispali iz Glavne, FP3) is counted before they go.
export function stageForPlayers(v: Pick<StageView, "teams" | "finalPlaces" | "glavna" | "dropLine">, own: number | null): Pick<StageView, "glavna" | "dropLine" | "teams"> {
  const hidden = hiddenFromPlayers(v);
  if (own != null) hidden.delete(own);
  const kept = (id: number) => !hidden.has(id);
  return {
    glavna: v.glavna.filter((r) => kept(r.id)),
    dropLine: v.dropLine == null ? null : v.glavna.slice(0, v.dropLine).filter((r) => kept(r.id)).length,
    teams: v.teams.filter((x) => kept(x.teamId)),
  };
}

// A dropped team's place in Glavna when it dropped: its row among the standings the line was drawn on (null when
// they are of a later Kolo, or it didn't drop)
export function droppedPlace(v: Pick<StageView, "glavna" | "droppingAfter" | "teams">, teamId: number): number | null {
  const x = v.teams.find((t) => t.teamId === teamId);
  if (x?.stage !== "dropped" || x.after !== v.droppingAfter) return null;
  const i = v.glavna.findIndex((r) => r.id === teamId);
  return i >= 0 ? i + 1 : null;
}
