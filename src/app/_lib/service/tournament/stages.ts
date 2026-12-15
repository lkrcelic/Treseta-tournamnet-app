import {Prisma} from "@prisma/client";
import {prisma} from "@/app/_lib/prisma";
import {BYE_TEAM_ID, isByeTeam} from "@/app/_lib/bye";
import {InvalidResultError} from "@/app/_lib/validation/validateResult";
import {NotFoundError} from "@/app/_lib/service/admin/tables";
import {KoloPair} from "@/app/_lib/matching/tournamentPairing";
import {TableResult} from "@/app/_lib/tournaments";
import {formatSettingsOf, TournamentFormat} from "@/app/_lib/tournamentFormat";
import {
  firstPlayoffTables,
  koloCount,
  koloStage,
  nextPlayoffTables,
  nextSwissTables,
  PlannedTable,
  playoffSeeds,
  repechageSwitch,
  seedsOfFirstRound,
  StageEntry,
  StageState,
  stageState,
  StageTournament,
  teamStage,
} from "@/app/_lib/tournamentStages";
import {lockTournament} from "./lock";
import {TOURNAMENT_NOT_FOUND} from "./tournaments";

// Švicarac + playoff in the database (phase 2, DECISIONS 168): reads a tournament's Glavna, Repasaž and playoff from
// its tables and three facts per team (_lib/tournamentStages.ts), makes its next Kolo's tables, stores who dropped out
// when the next Kolo is published, and switches a team's Repasaž (Prijave). The Kolos themselves (Složi, Objavi,
// Obriši) are in kola.ts, which calls in here for this format.

type Tx = Prisma.TransactionClient;

export const isStaged = (t: {format: TournamentFormat | string}) => t.format === "SWISS_PLAYOFF";

// A tournament's table as the stages read it
export type StageRound = {
  id: number;
  round_number: number | null;
  status: string;
  open: boolean;
  team1_id: number;
  team2_id: number;
  team1_wins: number;
  team2_wins: number;
  attendance: string | null;
  matches_per_round: number;
  majority: boolean;
  bracket_slot: number | null;
  matches: {player_pair1_score: number; player_pair2_score: number}[];
};

type StageRow = {
  format: TournamentFormat;
  playoff_size: number | null;
  repechage: boolean;
  repechage_fee: number;
  playoff_best_of: number[];
  third_place_best_of: number | null;
  rounds: number;
  matches_per_round: number;
};

export function stageTournamentOf(t: StageRow): StageTournament & {matches_per_round: number} {
  const f = formatSettingsOf(t);
  return {...f, rounds: t.rounds, matches_per_round: t.matches_per_round};
}

// Every published table as the standings read it (the playoff's too: stageState keeps to the Swiss ones)
export function tableResults(rounds: StageRound[]): TableResult[] {
  return rounds
    .filter((r) => r.status === "PUBLISHED")
    .map((r) => ({
      kolo: r.round_number ?? 0,
      team1Id: r.team1_id,
      team2Id: r.team2_id,
      team1Wins: r.team1_wins,
      team2Wins: r.team2_wins,
      open: r.open,
      started: true,
      diff: r.matches.reduce((sum, m) => sum + m.player_pair1_score - m.player_pair2_score, 0),
      scored: r.attendance !== "SKIPPED",
      matches: r.matches_per_round,
    }));
}

export const lastPublishedKolo = (rounds: Pick<StageRound, "status" | "round_number">[]) =>
  Math.max(0, ...rounds.filter((r) => r.status === "PUBLISHED").map((r) => r.round_number ?? 0));

// The tournament's teams as the stages read them. outAfter: a team that doesn't play now (left with Odlazimo or
// Otišli, excluded, inactive) left after the last Swiss Kolo it has a table in; playing: the teams that do (koloTeams)
export async function stageEntries(tx: Tx, tournamentId: number, rounds: StageRound[], playing: number[], swissKolos: number): Promise<StageEntry[]> {
  const rows = await tx.tournamentTeam.findMany({
    where: {tournament_id: tournamentId, status: "REGISTERED"},
    select: {team_id: true, eliminated_kolo: true, repechage_from: true, team: {select: {team_name: true}}},
  });
  const playingNow = new Set(playing);
  const lastTable = new Map<number, number>();
  for (const r of rounds) {
    const k = r.round_number ?? 0;
    if (r.status !== "PUBLISHED" || k > swissKolos) continue;
    for (const id of [r.team1_id, r.team2_id]) lastTable.set(id, Math.max(lastTable.get(id) ?? 0, k));
  }
  return rows.map((e) => ({
    teamId: e.team_id,
    name: e.team.team_name,
    eliminatedKolo: e.eliminated_kolo,
    repechageFrom: e.repechage_from,
    outAfter: playingNow.has(e.team_id) ? null : lastTable.get(e.team_id) ?? 0,
  }));
}

export type StageInputs = {
  t: StageTournament & {matches_per_round: number};
  entries: StageEntry[];
  results: TableResult[];
  published: number;
  state: StageState;
};

export async function stageInputs(tx: Tx, tournamentId: number, row: StageRow, rounds: StageRound[], playing: number[]): Promise<StageInputs> {
  const t = stageTournamentOf(row);
  const entries = await stageEntries(tx, tournamentId, rounds, playing, t.rounds);
  const results = tableResults(rounds);
  const published = lastPublishedKolo(rounds);
  return {t, entries, results, published, state: stageState(t, entries, results, published)};
}

// The playoff's tables of a Kolo as the next round reads them
function playoffTablesOf(rounds: StageRound[], kolo: number) {
  return rounds
    .filter((r) => r.round_number === kolo && r.status === "PUBLISHED" && r.bracket_slot != null)
    .map((r) => ({
      slot: r.bracket_slot!,
      team1: r.team1_id,
      team2: r.team2_id,
      team1Wins: r.team1_wins,
      team2Wins: r.team2_wins,
      matches: r.matches_per_round,
      // played to the end, or skipped (both teams out: nobody goes on)
      decided: !r.open,
    }));
}

// The playoff's seed of every team in it (from its first round's places), empty before the playoff
export function playoffSeedMap(t: StageTournament, rounds: StageRound[]): Map<number, number> {
  const size = t.playoff_size;
  if (size == null) return new Map();
  return seedsOfFirstRound(playoffTablesOf(rounds, t.rounds + 1), size);
}

export type StageKolo = {number: number; tables: PlannedTable[]; repeats: KoloPair[]};

// The tables of the tournament's next Kolo (number: the last published + 1), Kolo 2 on; Kolo 1 is drawn as in any
// tournament. Throws when it can't be made yet.
export function planStageKolo(i: StageInputs, rounds: StageRound[], number: number): StageKolo {
  const {t, state} = i;
  if (number > koloCount(t)) throw new InvalidResultError("Sva kola su već objavljena.");
  const stage = koloStage(t, number);
  if (stage.kind === "swiss") {
    if (!state.next) throw new InvalidResultError(`Kolo ${number - 1} još traje: sljedeće se slaže kad svi stolovi završe.`);
    const {tables, repeats} = nextSwissTables(t, i.entries, i.results, state.next);
    return {number, tables: tables.map((x) => (isByeTeam(x.team2) ? {...x, team2: BYE_TEAM_ID} : x)), repeats};
  }
  if (stage.round === 0) {
    const seeds = playoffSeeds(t, state);
    if (!seeds) throw new InvalidResultError(`Kolo ${t.rounds} još traje: playoff se slaže kad svi stolovi završe.`);
    if (seeds.length < 2) throw new InvalidResultError("Za playoff trebaju barem dvije ekipe.");
    return {number, tables: firstPlayoffTables(t, seeds, BYE_TEAM_ID), repeats: []};
  }
  const before = playoffTablesOf(rounds, number - 1);
  // the teams out of the tournament (a no-show at their table, Isključi, Otišli) aren't seated again (DECISIONS 174)
  const out = new Set(i.entries.filter((e) => e.outAfter != null).map((e) => e.teamId));
  const tables = before.length === 0 ? null : nextPlayoffTables(t, number, before, playoffSeedMap(t, rounds), BYE_TEAM_ID, out);
  if (!tables) throw new InvalidResultError(`${stage.round === 1 ? "Prva runda" : "Runda prije"} playoffa još traje: sljedeća se slaže kad svi mečevi završe.`);
  return {number, tables, repeats: []};
}

// The teams a Kolo's tables seat (not the bye)
export const seatedTeams = (tables: {team1: number; team2: number}[]) => Array.from(new Set(tables.flatMap((x) => [x.team1, x.team2]).filter((id) => !isByeTeam(id))));

// Objavi Kolo number: the drops after the Kolo before it are stored (eliminated_kolo), so a result corrected from now on
// changes the standings only; a repasaž of a team that didn't drop (a correction kept it in Glavna) is taken away.
// The first playoff round stores the last Swiss Kolo's drops.
export async function storeDrops(tx: Tx, tournamentId: number, i: StageInputs, number: number): Promise<void> {
  const k = number - 1;
  if (k < 1 || k > i.t.rounds) return;
  const kolo = i.state.kolos.find((x) => x.kolo === k);
  if (!kolo || kolo.frozen) return;
  await tx.tournamentTeam.updateMany({where: {tournament_id: tournamentId, eliminated_kolo: k}, data: {eliminated_kolo: null}});
  if (kolo.drops.length > 0) await tx.tournamentTeam.updateMany({where: {tournament_id: tournamentId, team_id: {in: kolo.drops}}, data: {eliminated_kolo: k}});
  const dropped = i.state.kolos.flatMap((x) => x.drops);
  await tx.tournamentTeam.updateMany({
    where: {tournament_id: tournamentId, repechage_from: {not: null}, team_id: {notIn: dropped}},
    data: {repechage_from: null, repechage_at: null, repechage_by: null},
  });
}

// Obriši a published Kolo: the drops after the Kolo before it are counted from the standings again, and a repasaž
// from it is open again (it isn't published any more)
export async function unstoreDrops(tx: Tx, tournamentId: number, t: StageTournament, number: number): Promise<void> {
  const k = number - 1;
  if (k < 1 || k > t.rounds) return;
  await tx.tournamentTeam.updateMany({where: {tournament_id: tournamentId, eliminated_kolo: {gte: k}}, data: {eliminated_kolo: null}});
}

export const REPECHAGE_LOCKED = (from: number, name: string) => `Repasaž je zaključan: ekipa igra u Repasažu od ${name}.`;
export const REPECHAGE_NOT_DROPPED = "Ekipa je u Glavnoj: repasaž se uključuje tek kad ispadne, kad svi stolovi kola završe.";

// Prijave's Repasaž switch (Platili repasaž; the app keeps no money). On: only for a team that dropped out of Glavna
// after a Kolo played to the end, and without a repasaž; it plays in Repasaž from the first Kolo not published yet (a
// team out after the last Swiss Kolo only joins Repasaž's standings, for the playoff). Off: while that Kolo isn't
// published; once it is, the switch is locked and the team leaves only by Otišli. A waiting draft is made again by the
// caller, so the team comes into it or out of it.
export async function setRepechageIn(tx: Tx, tournamentId: number, teamId: number, on: boolean, adminId: number, i: StageInputs): Promise<boolean> {
  const {t, state, published} = i;
  if (!t.repechage) throw new InvalidResultError("Ovaj turnir nema repasaž.");
  const entry = i.entries.find((e) => e.teamId === teamId);
  if (!entry) throw new NotFoundError("Ekipa nije prijavljena na ovaj turnir.");
  const stage = teamStage(state, entry, published);
  const now = repechageSwitch(stage);
  if (on) {
    if (stage?.kind === "repasaz") return false;
    if (published > t.rounds) throw new InvalidResultError("Playoff je počeo: repasaž se više ne uključuje.");
    if (stage?.kind === "gone") throw new InvalidResultError("Ekipa je otišla s turnira.");
    if (now !== "open") throw new InvalidResultError(REPECHAGE_NOT_DROPPED);
    await tx.tournamentTeam.update({
      where: {tournament_id_team_id: {tournament_id: tournamentId, team_id: teamId}},
      data: {repechage_from: published + 1, repechage_at: new Date(), repechage_by: adminId},
    });
    return true;
  }
  if (stage?.kind !== "repasaz") return false;
  if (stage.locked) throw new InvalidResultError(REPECHAGE_LOCKED(stage.from, stage.from > t.rounds ? "playoffa" : `Kola ${stage.from}`));
  await tx.tournamentTeam.update({
    where: {tournament_id_team_id: {tournament_id: tournamentId, team_id: teamId}},
    data: {repechage_from: null, repechage_at: null, repechage_by: null},
  });
  return true;
}

// For callers outside a Kolo's transaction: the tournament locked, its tables and stage read
export async function withStages<T>(tournamentId: number, run: (tx: Tx, row: NonNullable<Awaited<ReturnType<Tx["tournament"]["findUnique"]>>>) => Promise<T>): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await lockTournament(tx, tournamentId);
    const row = await tx.tournament.findUnique({where: {tournament_id: tournamentId}});
    if (!row) throw new NotFoundError(TOURNAMENT_NOT_FOUND);
    return run(tx, row);
  }, {timeout: 30_000});
}
