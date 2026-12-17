import {MatchEnd, Prisma} from "@prisma/client";
import {prisma} from "@/app/_lib/prisma";
import {isByeTeam} from "@/app/_lib/bye";
import {InvalidResultError} from "@/app/_lib/validation/validateResult";
import {addCompetitionTable, NotFoundError} from "@/app/_lib/service/admin/tables";
import {replayRatings} from "@/app/_lib/service/admin/recalc";
import {createByeMatches} from "@/app/_lib/service/round/insertPairRounds";
import {firstKoloPairs, KoloPair, swissPairs} from "@/app/_lib/matching/tournamentPairing";
import {seatRounds, smokingRecords} from "@/app/_lib/matching/smokingTables";
import {teamSmokers} from "@/app/_lib/service/team/smokers";
import {toSmokingTable} from "@/app/_lib/service/round/smoking";
import {draftIsStale, KOLO_MAX, nextKoloOnlyError, opponentsOf, rankTeams, TableResult, tournamentTotals} from "@/app/_lib/tournaments";
import {beforeTournamentDay, KOLO_BEFORE_DAY, koloTeams, TOO_FEW_TEAMS} from "@/app/_lib/tournamentDay";
import {dayClosed, dayEntries, runStartSwitch, windowOf} from "./day";
import {lockTournament} from "./lock";
import {TOURNAMENT_NOT_FOUND} from "./tournaments";
import {notPlayableError, playable} from "@/app/_lib/tournamentFormat";
import {koloCount, koloStage, PlannedTable, tableWinGames} from "@/app/_lib/tournamentStages";
import {isStaged, planStageKolo, seatedTeams, setRepechageIn, StageInputs, stageInputs, storeDrops, unstoreDrops} from "./stages";

// A tournament's Kolos (Turniri · Kola). A Kolo is made as a draft only the admins see (Skica Kola N): Kolo 1 drawn
// at random whenever the admin wants it (sign-ups open or closed, before or after Okupljanje and Početak), every later
// one paired by the standings once the Kolo before it is played to the end. Only the teams that confirmed arrival are
// in a Kolo (koloTeams, DECISIONS 103). Objavi kolo publishes it; publishing Kolo 1 starts the tournament. Players
// never see a draft. With Pušački stolovi, the matches with the most smokers sit at them, counting this tournament's
// Kolos only (DECISIONS 100, 101). They are picked on Skica kola, as on the league's Novo kolo, and the tournament
// remembers them for the Kolos made after it, by Složi or by themselves (DECISIONS 127).

type Tx = Prisma.TransactionClient;

// Publishing a Kolo made from other teams than the ones that play now (a team signed off, came in, confirmed arrival,
// left or was excluded or let back after it was made; a later Kolo's draft is made by itself as soon as the Kolo
// before it ends)
export const STALE_DRAFT = "STALE_DRAFT";
export const STALE_DRAFT_ERROR = "Popis ekipa se promijenio nakon što je kolo složeno. Složi ga ponovo pa objavi.";

export class StaleDraftError extends Error {
  constructor() {
    super(STALE_DRAFT_ERROR);
    this.name = "StaleDraftError";
  }
}

export const STAGED_ROUNDS_FIXED = "Švicarac + playoff ne dobiva nova kola: ispadanja i playoff su složeni po broju kola.";
export const STAGED_DELETE_LAST = "Briše se samo zadnje složeno kolo.";

export type MadeKolo = {number: number; tables: number; repeats: KoloPair[]};

const roundSelect = {
  id: true,
  round_date: true,
  location_slot: true,
  round_number: true,
  table_number: true,
  status: true,
  open: true,
  team1_id: true,
  team2_id: true,
  team1_wins: true,
  team2_wins: true,
  active: true,
  attendance: true,
  matches_per_round: true,
  majority: true,
  bracket_slot: true,
  smoking_table: true,
  team1_smokers: true,
  team2_smokers: true,
  matches: {select: {player_pair1_score: true, player_pair2_score: true}},
} as const;

type KoloTournament = {tournament_id: number; max_teams: number | null; date: Date; gathering_time: string | null; start_time: string | null; arrival_closed_at: Date | null; started_at: Date | null};

// The teams a Kolo is made from: in the tournament, active (Aktivna), not excluded and confirmed (koloTeams). Before the
// start time's switch, the ones it would leave playing; before the tournament's day, all of them (a sketch, DECISIONS
// 175).
export async function playingTeams(tx: Tx, t: KoloTournament): Promise<number[]> {
  return koloTeams(await dayEntries(tx, t.tournament_id), t.max_teams, {confirmation: windowOf(t) != null, switched: dayClosed(t), before: beforeTournamentDay(t.date)});
}

async function tournamentRounds(tx: Tx, tournamentId: number) {
  return tx.round.findMany({where: {tournamentRounds: {some: {tournament_id: tournamentId}}}, select: roundSelect});
}

type RoundRow = Awaited<ReturnType<typeof tournamentRounds>>[number];

const lastPublished = (rounds: RoundRow[]) => Math.max(0, ...rounds.filter((r) => r.status === "PUBLISHED").map((r) => r.round_number ?? 0));

export async function dropTables(tx: Tx, ids: number[]) {
  if (ids.length === 0) return;
  await tx.ongoingMatch.deleteMany({where: {round_id: {in: ids}}});
  await tx.match.deleteMany({where: {round_id: {in: ids}}});
  await tx.round.deleteMany({where: {id: {in: ids}}});
}

// The next Kolo's pairs: drawn for Kolo 1, by the standings after the published Kolos for the others
async function pairsFor(tx: Tx, number: number, rounds: RoundRow[], teamIds: number[]): Promise<{pairs: KoloPair[]; repeats: KoloPair[]}> {
  if (number === 1) return {pairs: firstKoloPairs(teamIds), repeats: []};
  const results: TableResult[] = rounds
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
  const totals = tournamentTotals(teamIds, results);
  const names = new Map((await tx.team.findMany({where: {team_id: {in: teamIds}}, select: {team_id: true, team_name: true}})).map((t) => [t.team_id, t.team_name]));
  const opponents = opponentsOf(results);
  const ranked = rankTeams(teamIds.map((id) => ({id, name: names.get(id) ?? "", totals: totals.get(id)!})), results);
  return swissPairs(ranked.map((t) => ({id: t.id, points: t.totals.points, difference: t.totals.difference, opponents: opponents.get(t.id) ?? []})));
}

// How a Kolo's tables are seated: the tournament's Pušački stolovi, the teams' smokers now, and every team's turns at a
// smoking table in this tournament's published Kolos (one day, so no missed nights). null: no smoking tables.
async function smokingOf(tx: Tx, t: {date: Date}, rounds: RoundRow[], teams: number[], tables: number[]) {
  const smokers = await teamSmokers(teams, tx);
  const records = smokingRecords(rounds.filter((r) => r.status === "PUBLISHED").map(toSmokingTable), t.date.toISOString().slice(0, 10));
  return {smokers, setup: tables.length ? {tables, smokers, records} : null};
}

// Skica kola's Pušački stolovi changed: the waiting draft keeps its matches (also the ones the admin paired by hand) and
// only sits again, as the pairing is made first and the smoking tables decide only where a match sits. Its tables are
// numbered 1, 2, … in their order, the bye last.
async function reseatDraft(tx: Tx, t: {date: Date}, rounds: RoundRow[], draft: RoundRow[], tables: number[]) {
  const ordered = [...draft].sort((a, b) => (a.table_number ?? 0) - (b.table_number ?? 0) || a.id - b.id);
  const teams = Array.from(new Set(ordered.flatMap((r) => [r.team1_id, r.team2_id]).filter((id) => !isByeTeam(id))));
  const {smokers, setup} = await smokingOf(tx, t, rounds, teams, tables);
  const [seated] = seatRounds([ordered.map((r) => ({id: r.id, teamOne: {id: r.team1_id}, teamTwo: {id: r.team2_id}}))], setup);
  for (const s of seated) {
    await tx.round.update({
      where: {id: s.id},
      data: {table_number: s.table, smoking_table: s.smoking, team1_smokers: smokers.get(s.teamOne.id) ?? 0, team2_smokers: smokers.get(s.teamTwo.id) ?? 0},
    });
  }
}

const stageOf = (t: Parameters<typeof stageInputs>[2]) => ({format: t.format, playoff_size: t.playoff_size, rounds: t.rounds});

// A staged Kolo's tables (Švicarac + playoff): a Swiss Kolo of Glavna and Repasaž seated as any Kolo (Pušački stolovi
// too), a playoff round with its tables numbered by their place in the round (the final 1, the match for 3rd place 2;
// smoking tables aren't looked at, DECISIONS 168 E), each won by the majority of its games
async function createStageTables(tx: Tx, t: KoloTournament & {date: Date; declarations: boolean; score_threshold: number; match_end: MatchEnd}, tournamentId: number, rounds: RoundRow[], number: number, planned: PlannedTable[], smokingTables: number[]) {
  const playoff = planned.some((x) => x.majority);
  const teams = seatedTeams(planned);
  const {smokers, setup} = await smokingOf(tx, t, rounds, teams, playoff ? [] : smokingTables);
  const [seated] = seatRounds([planned.map((x) => ({teamOne: {id: x.team1}, teamTwo: {id: x.team2}, planned: x}))], setup);
  for (const s of seated) {
    const x = s.planned;
    const bye = isByeTeam(x.team1) || isByeTeam(x.team2);
    const wins = tableWinGames(x);
    const round = await tx.round.create({
      data: {
        round_number: number,
        round_date: t.date,
        team1_id: x.team1,
        team2_id: x.team2,
        table_number: x.slot ?? s.table,
        smoking_table: x.majority ? false : s.smoking,
        team1_smokers: smokers.get(x.team1) ?? 0,
        team2_smokers: smokers.get(x.team2) ?? 0,
        status: "DRAFT",
        matches_per_round: x.matches,
        majority: x.majority,
        bracket_slot: x.slot,
        declarations: t.declarations,
        score_threshold: t.score_threshold,
        match_end: t.match_end,
        ...(bye && {team1_wins: isByeTeam(x.team1) ? 0 : wins, team2_wins: isByeTeam(x.team1) ? wins : 0, open: false}),
        tournamentRounds: {create: {tournament_id: tournamentId}},
      },
      select: {id: true},
    });
    if (bye) await createByeMatches(tx, round.id, x.team1, t.date, wins, t.score_threshold);
  }
}

// Složi Kolo N (and Složi ponovo with redo): makes the next Kolo's draft, or makes the waiting one again. Without redo a
// draft that is already there is kept (two taps make one draft). smokingTables (Skica kola's Pušački stolovi, empty:
// none) are remembered by the tournament for every Kolo made from now on; given without redo while a draft waits, they
// seat the draft's matches again. Left out: the tournament's last ones.
export async function makeKoloDraft(tournamentId: number, {redo = false, smokingTables}: {redo?: boolean; smokingTables?: number[]} = {}): Promise<MadeKolo> {
  return prisma.$transaction(async (tx) => {
    await lockTournament(tx, tournamentId);
    const t = await tx.tournament.findUnique({where: {tournament_id: tournamentId}});
    if (!t) throw new NotFoundError(TOURNAMENT_NOT_FOUND);
    if (t.cancelled_at) throw new InvalidResultError("Turnir je otkazan.");
    // a format not built yet (Grupe + playoff, Playoff) is refused rather than played as a plain Swiss
    if (!playable(t.format) && !isStaged(t)) throw new InvalidResultError(notPlayableError(t.format));

    const rounds = await tournamentRounds(tx, tournamentId);
    const last = lastPublished(rounds);
    const number = last + 1;
    if (number > koloCount(stageOf(t))) throw new InvalidResultError("Sva kola su već objavljena.");
    const tables = smokingTables ? Array.from(new Set(smokingTables)).sort((a, b) => a - b) : t.smoking_tables;
    if (smokingTables) await tx.tournament.update({where: {tournament_id: tournamentId}, data: {smoking_tables: tables}});
    const draft = rounds.filter((r) => r.status !== "PUBLISHED");
    if (draft.length > 0 && !redo) {
      if (smokingTables) await reseatDraft(tx, t, rounds, draft, tables);
      return {number, tables: draft.length, repeats: []};
    }

    // Kolo 1 is made whenever the admin wants it, sign-ups open or not, before Okupljanje and Početak or after (DECISIONS
    // 103): it takes the confirmed teams there are now, and a team that confirms later makes the draft stale
    if (number > 1 && rounds.some((r) => r.status === "PUBLISHED" && r.round_number === last && r.open)) {
      throw new InvalidResultError(`Kolo ${last} još traje: sljedeće se slaže kad svi stolovi završe.`);
    }
    // only the teams that play: in, active, not excluded and confirmed (Slobodna runda, inactive, excluded and
    // unconfirmed teams get no pair)
    const teams = await playingTeams(tx, t);
    if (teams.length < 2) throw new InvalidResultError(TOO_FEW_TEAMS);

    // Švicarac + playoff from Kolo 2: Glavna and Repasaž, then the playoff's rounds (DECISIONS 168)
    if (isStaged(t) && number > 1) {
      const plan = planStageKolo(await stageInputs(tx, tournamentId, t, rounds, teams), rounds, number);
      await dropTables(tx, draft.map((r) => r.id));
      await createStageTables(tx, t, tournamentId, rounds, plan.number, plan.tables, tables);
      return {number, tables: plan.tables.length, repeats: plan.repeats};
    }

    await dropTables(tx, draft.map((r) => r.id));
    const {pairs, repeats} = await pairsFor(tx, number, rounds, teams);
    // the tables in the pairing's order, the bye last; with Pušački stolovi the matches with the most smokers sit there,
    // and of those with as many, the teams that sat at one fewer times in this tournament's published Kolos
    const {smokers, setup} = await smokingOf(tx, t, rounds, teams, tables);
    const [seated] = seatRounds([pairs.map(([a, b]) => ({teamOne: {id: a}, teamTwo: {id: b}}))], setup);
    for (const s of seated) {
      const team1 = s.teamOne.id;
      const team2 = s.teamTwo.id;
      const bye = isByeTeam(team1) || isByeTeam(team2);
      const round = await tx.round.create({
        data: {
          round_number: number,
          round_date: t.date,
          team1_id: team1,
          team2_id: team2,
          table_number: s.table,
          smoking_table: s.smoking,
          // each team's smokers when it was seated, as at a league's table: the turns count from them
          team1_smokers: smokers.get(team1) ?? 0,
          team2_smokers: smokers.get(team2) ?? 0,
          status: "DRAFT",
          matches_per_round: t.matches_per_round,
          // with zvanja or "bez zvanja", and to 41 or 51, as the tournament says when the Kolo is made
          declarations: t.declarations,
          score_threshold: t.score_threshold,
          match_end: t.match_end,
          // the bye's table is won by the real team at once (2:0, 1:0 at a table of one match), as in a league
          ...(bye && {
            team1_wins: isByeTeam(team1) ? 0 : t.matches_per_round,
            team2_wins: isByeTeam(team1) ? t.matches_per_round : 0,
            open: false,
          }),
          tournamentRounds: {create: {tournament_id: tournamentId}},
        },
        select: {id: true},
      });
      if (bye) await createByeMatches(tx, round.id, team1, t.date, t.matches_per_round, t.score_threshold);
    }
    return {number, tables: pairs.length, repeats};
  }, {timeout: 30_000});
}

// Objavi kolo: the draft's tables go out to the players, from the tournament's day on (before it a Kolo is only a
// sketch, DECISIONS 175). Publishing Kolo 1 starts the tournament: sign-ups are closed for good (not with Otvorene
// prijave), and if Početak hasn't come yet its switch runs now: the teams that didn't confirm become inactive and the
// confirmed waiting teams come in while there is room, the same teams the draft was made from.
export async function publishKolo(tournamentId: number, number: number): Promise<{publishedAt: string}> {
  return prisma.$transaction(async (tx) => {
    await lockTournament(tx, tournamentId);
    const t = await tx.tournament.findUnique({where: {tournament_id: tournamentId}});
    if (!t) throw new NotFoundError(TOURNAMENT_NOT_FOUND);
    if (t.cancelled_at) throw new InvalidResultError("Turnir je otkazan.");
    if (beforeTournamentDay(t.date)) throw new InvalidResultError(KOLO_BEFORE_DAY);
    const rounds = await tournamentRounds(tx, tournamentId);
    const tables = rounds.filter((r) => r.round_number === number && r.status !== "PUBLISHED");
    if (tables.length === 0) throw new NotFoundError("Skica tog kola ne postoji.");
    if (rounds.some((r) => r.status === "PUBLISHED" && r.round_number === number - 1 && r.open)) {
      throw new InvalidResultError(`Kolo ${number - 1} još traje.`);
    }
    const draft = tables.map((r) => ({team1Id: r.team1_id, team2Id: r.team2_id}));
    const playing = await playingTeams(tx, t);
    // a staged Kolo seats the teams its plan seats now: Glavna and Repasaž (a repasaž switched, a correction moved the
    // line), or the playoff's
    let stage: StageInputs | null = null;
    if (isStaged(t) && number > 1) {
      stage = await stageInputs(tx, tournamentId, t, rounds, playing);
      let expected: number[];
      try {
        expected = seatedTeams(planStageKolo(stage, rounds.filter((r) => r.status === "PUBLISHED"), number).tables);
      } catch (error) {
        if (error instanceof InvalidResultError) throw new StaleDraftError();
        throw error;
      }
      if (draftIsStale(draft, expected)) throw new StaleDraftError();
    } else if (draftIsStale(draft, playing)) throw new StaleDraftError();
    const now = new Date();
    if (stage) await storeDrops(tx, tournamentId, stage, number);
    if (number === 1 && !dayClosed(t) && windowOf(t) != null) await runStartSwitch(tx, t, now);
    await tx.round.updateMany({where: {id: {in: tables.map((r) => r.id)}}, data: {status: "PUBLISHED", published_at: now, draft_order: null}});
    // the tournament starts: the arrival window is over (the switch above, or none without a start time) and sign-ups
    // close — unless it has Otvorene prijave, where they stay open until the last Kolo is made (DECISIONS #88)
    if (number === 1) {
      await tx.tournament.update({
        where: {tournament_id: tournamentId},
        data: {started_at: now, ...(t.open_signups ? {} : {registrations_open: false}), arrival_closed_at: t.arrival_closed_at ?? now},
      });
    }
    return {publishedAt: now.toISOString()};
  }, {timeout: 30_000});
}

// Once every table of the last Kolo published is played, the next Kolo's draft is made by itself. The admin publishes
// it, unless the tournament has Automatska kola on just then: then it goes out at once. Called after a tournament's
// table closes and when the admin's page is read; quiet when it isn't time.
// Švicarac + playoff (DECISIONS 168): with a repasaž the Swiss Kolos are always published by the admin (who collects the
// repasaži first), without one Automatska kola as for any tournament; the playoff's first round is always a draft and
// Objavi; its later rounds go out by themselves as soon as the round before is played (afterTable: called after a
// table closed; on a read of the admin's page the draft waits, so a round the admin deleted isn't out again at once).
export async function ensureNextKoloDraft(tournamentId: number, {afterTable = false}: {afterTable?: boolean} = {}): Promise<void> {
  const t = await prisma.tournament.findUnique({where: {tournament_id: tournamentId}, select: {started_at: true, cancelled_at: true, rounds: true, format: true, playoff_size: true, repechage: true}});
  if (!t || !t.started_at || t.cancelled_at) return;
  const rounds = await prisma.round.findMany({where: {tournamentRounds: {some: {tournament_id: tournamentId}}}, select: {round_number: true, status: true, open: true}});
  const last = Math.max(0, ...rounds.filter((r) => r.status === "PUBLISHED").map((r) => r.round_number ?? 0));
  if (last === 0 || last >= koloCount(t)) return;
  if (rounds.some((r) => r.status !== "PUBLISHED")) return;
  if (rounds.some((r) => r.round_number === last && r.open)) return;
  try {
    const {number} = await makeKoloDraft(tournamentId);
    // the setting as it is now, not as it was when the tournament was made
    const now = await prisma.tournament.findUnique({where: {tournament_id: tournamentId}, select: {auto_publish: true}});
    const stage = isStaged(t) ? koloStage({...t, playoff_best_of: [], third_place_best_of: null}, number) : null;
    const auto =
      stage == null || stage.kind === "swiss" ? !!now?.auto_publish && !(isStaged(t) && t.repechage) : stage.round > 0 && afterTable;
    if (auto) await publishKolo(tournamentId, number);
  } catch (error) {
    // another request made or published it first, or the admin changed something meanwhile: the page shows what is there
    if (!(error instanceof InvalidResultError) && !(error instanceof NotFoundError) && !(error instanceof StaleDraftError)) throw error;
  }
}

// Dodaj kolo (Kola's +): the tournament gets Kolo n, one more than it had. A second tap that finds Kolo n already there
// changes nothing. A tournament played to the end goes on: its next Kolo's draft comes as after any other Kolo.
export async function addKolo(tournamentId: number, n: number): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await lockTournament(tx, tournamentId);
    const t = await tx.tournament.findUnique({where: {tournament_id: tournamentId}, select: {rounds: true, cancelled_at: true, format: true}});
    if (!t) throw new NotFoundError(TOURNAMENT_NOT_FOUND);
    if (t.cancelled_at) throw new InvalidResultError("Turnir je otkazan.");
    // Švicarac + playoff keeps its Broj kola: the drops and the playoff are planned from it (DECISIONS 168 H)
    if (isStaged(t)) throw new InvalidResultError(STAGED_ROUNDS_FIXED);
    if (n === t.rounds) return;
    if (n !== t.rounds + 1) throw new InvalidResultError(nextKoloOnlyError(t.rounds));
    if (n > KOLO_MAX) throw new InvalidResultError(`Turnir ima najviše ${KOLO_MAX} kola.`);
    await tx.tournament.update({where: {tournament_id: tournamentId}, data: {rounds: n}});
  });
  await ensureNextKoloDraft(tournamentId);
}

// Obriši kolo (the bin on every Kolo of Kola, whatever its state, DECISIONS #87): the tournament is one Kolo shorter
// and keeps at least one, and the Kolos after the deleted one move up a number. What is deleted is this Kolo's tables
// (the bye's too) and those of every made Kolo after it, because those were paired by its results — so deleting a
// Kolo nobody has made deletes nothing at all, and deleting Kolo 1 of a tournament being played clears what was
// played and leaves the plan ready to be made again. A Kolo someone has played at goes only with withResults (the
// admin saw the warning): its games, the ones being played too, go, and ratings are counted again without them. A
// second tap that finds it gone changes nothing. A tournament whose remaining Kolos are all played is over.
export async function deleteKolo(tournamentId: number, n: number, {withResults = false}: {withResults?: boolean} = {}): Promise<void> {
  await prisma.$transaction(
    async (tx) => {
      await lockTournament(tx, tournamentId);
      const t = await tx.tournament.findUnique({where: {tournament_id: tournamentId}, select: {rounds: true, cancelled_at: true, format: true, playoff_size: true}});
      if (!t) throw new NotFoundError(TOURNAMENT_NOT_FOUND);
      if (t.cancelled_at) throw new InvalidResultError("Turnir je otkazan.");
      if (isStaged(t)) {
        await deleteStagedKolo(tx, tournamentId, t, n, withResults);
        return;
      }
      if (n < 1 || n > t.rounds) return;
      // this Kolo and every Kolo after it that is made: those were paired by this one's results, so they go together
      const tables = await tx.round.findMany({
        where: {round_number: {gte: n}, tournamentRounds: {some: {tournament_id: tournamentId}}},
        select: {id: true, round_number: true, team1_id: true, team2_id: true, open: true, status: true, _count: {select: {matches: true, ongoingMatches: true}}},
      });
      // the tournament is always one Kolo shorter; what is deleted is the tables above, if there are any
      const left = t.rounds - 1;
      if (left < 1) throw new InvalidResultError("Turnir mora imati barem jedno kolo.");
      const real = tables.filter((r) => !isByeTeam(r.team1_id) && !isByeTeam(r.team2_id));
      const startedAt = real.filter((r) => !r.open || r._count.matches > 0 || r._count.ongoingMatches > 0);
      if (startedAt.length > 0 && !withResults) {
        const kola = Array.from(new Set(startedAt.map((r) => r.round_number ?? 0))).sort((a, b) => a - b);
        throw new InvalidResultError(
          `Za stolovima ${kola.length > 1 ? `kola ${kola.join(", ")}` : `Kola ${kola[0]}`} se već igra ili je odigrano: brisanje briše i rezultate. Potvrdi brisanje s rezultatima.`
        );
      }
      await dropTables(tx, tables.map((r) => r.id));
      await tx.tournament.update({where: {tournament_id: tournamentId}, data: {rounds: left}});
      // a table played to the end changed ratings: count them again without it
      if (real.some((r) => !r.open && r.status === "PUBLISHED")) await replayRatings(tx);
    },
    {timeout: 60_000}
  );
}

// Obriši kolo of Švicarac + playoff (DECISIONS 168, §10.7): only the last Kolo made goes, and the tournament keeps its
// Broj kola (the drops and the playoff are planned from it). Deleting a published Kolo counts the drops after the Kolo
// before it from the standings again, and a repasaž from it is open again.
async function deleteStagedKolo(tx: Tx, tournamentId: number, t: {rounds: number; format: string; playoff_size: number | null}, n: number, withResults: boolean) {
  const tables = await tx.round.findMany({
    where: {tournamentRounds: {some: {tournament_id: tournamentId}}},
    select: {id: true, round_number: true, team1_id: true, team2_id: true, open: true, status: true, _count: {select: {matches: true, ongoingMatches: true}}},
  });
  const lastMade = Math.max(0, ...tables.map((r) => r.round_number ?? 0));
  if (lastMade === 0 || n > lastMade) return;
  if (n !== lastMade) throw new InvalidResultError(STAGED_DELETE_LAST);
  const mine = tables.filter((r) => r.round_number === n);
  const real = mine.filter((r) => !isByeTeam(r.team1_id) && !isByeTeam(r.team2_id));
  const startedAt = real.filter((r) => !r.open || r._count.matches > 0 || r._count.ongoingMatches > 0);
  if (startedAt.length > 0 && !withResults) {
    throw new InvalidResultError(`Za stolovima Kola ${n} se već igra ili je odigrano: brisanje briše i rezultate. Potvrdi brisanje s rezultatima.`);
  }
  await dropTables(tx, mine.map((r) => r.id));
  if (mine.some((r) => r.status === "PUBLISHED")) await unstoreDrops(tx, tournamentId, {format: "SWISS_PLAYOFF", playoff_size: t.playoff_size, rounds: t.rounds, repechage: true, playoff_best_of: [], third_place_best_of: null}, n);
  if (real.some((r) => !r.open && r.status === "PUBLISHED")) await replayRatings(tx);
}

// The tournament a table belongs to (null for a league's table)
export async function tournamentOfRound(roundId: number): Promise<number | null> {
  const link = await prisma.tournamentRound.findFirst({where: {round_id: roundId}, select: {tournament_id: true}});
  return link?.tournament_id ?? null;
}

// After a table of a tournament closed: the next Kolo's draft, if it was the last table of its Kolo. Never fails the
// request that closed the table.
export async function afterTableClosed(roundId: number | null): Promise<void> {
  if (roundId == null) return;
  try {
    const tournamentId = await tournamentOfRound(roundId);
    if (tournamentId != null) await ensureNextKoloDraft(tournamentId, {afterTable: true});
  } catch (error) {
    console.error(error);
  }
}

// Švicarac + playoff (DECISIONS 168): a waiting draft that seats other teams than its plan seats now (a repasaž was
// switched, a corrected result moved the drop line) is made again; one that seats the same teams stays as it is (the
// admin may have paired it by hand). Never fails the request that changed it.
export async function remakeStaleStagedDraft(tournamentId: number): Promise<void> {
  try {
    const stale = await prisma.$transaction(async (tx) => {
      const t = await tx.tournament.findUnique({where: {tournament_id: tournamentId}});
      if (!t || !isStaged(t) || !t.started_at || t.cancelled_at) return false;
      const rounds = await tournamentRounds(tx, tournamentId);
      const draft = rounds.filter((r) => r.status !== "PUBLISHED");
      const number = lastPublished(rounds) + 1;
      if (draft.length === 0 || number < 2) return false;
      const stage = await stageInputs(tx, tournamentId, t, rounds, await playingTeams(tx, t));
      try {
        const expected = seatedTeams(planStageKolo(stage, rounds.filter((r) => r.status === "PUBLISHED"), number).tables);
        return draftIsStale(draft.map((r) => ({team1Id: r.team1_id, team2Id: r.team2_id})), expected);
      } catch (error) {
        if (error instanceof InvalidResultError) return false;
        throw error;
      }
    });
    if (stale) await makeKoloDraft(tournamentId, {redo: true});
  } catch (error) {
    console.error(error);
  }
}

// Prijave's Repasaž switch (Platili repasaž, DECISIONS 168): on for a team that dropped out of Glavna, off until the
// Kolo it plays Repasaž from is published; the waiting draft is made again with it in or out
export async function setRepechage(tournamentId: number, teamId: number, on: boolean, adminId: number): Promise<void> {
  const changed = await prisma.$transaction(async (tx) => {
    await lockTournament(tx, tournamentId);
    const t = await tx.tournament.findUnique({where: {tournament_id: tournamentId}});
    if (!t) throw new NotFoundError(TOURNAMENT_NOT_FOUND);
    if (t.cancelled_at) throw new InvalidResultError("Turnir je otkazan.");
    if (!isStaged(t) || !t.repechage) throw new InvalidResultError("Ovaj turnir nema repasaž.");
    if (!t.started_at) throw new InvalidResultError("Turnir još nije počeo: repasaž se uključuje ekipi koja ispadne.");
    const rounds = await tournamentRounds(tx, tournamentId);
    return setRepechageIn(tx, tournamentId, teamId, on, adminId, await stageInputs(tx, tournamentId, t, rounds, await playingTeams(tx, t)));
  }, {timeout: 30_000});
  if (changed) await remakeStaleStagedDraft(tournamentId);
}

// After a finished match's hands were corrected: a staged tournament's waiting draft follows the standings
export async function afterStagedCorrection(roundId: number | null): Promise<void> {
  if (roundId == null) return;
  const tournamentId = await tournamentOfRound(roundId);
  if (tournamentId != null) await remakeStaleStagedDraft(tournamentId);
}

// Novi stol in a tournament's Kolo (a draft or a published one), with two teams in the tournament or one and the bye
export async function addKoloTable(tournamentId: number, number: number, team1Id: number, team2Id: number): Promise<number> {
  const t = await prisma.tournament.findUnique({where: {tournament_id: tournamentId}, select: {date: true}});
  if (!t) throw new NotFoundError(TOURNAMENT_NOT_FOUND);
  return addCompetitionTable({kind: "tournament", id: tournamentId}, t.date, number, team1Id, team2Id);
}
