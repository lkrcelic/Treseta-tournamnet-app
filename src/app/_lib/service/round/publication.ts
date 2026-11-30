import {Prisma} from "@prisma/client";
import {prisma} from "@/app/_lib/prisma";
import {teamLabel} from "@/app/_lib/bye";
import {recalcTeamScores} from "@/app/_lib/service/admin/recalc";
import {NotFoundError} from "@/app/_lib/service/admin/tables";
import {nightValue} from "@/app/_lib/service/league/nights";
import {lockArrivals, notHereTonight} from "@/app/_lib/service/league/arrival";
import {InvalidResultError} from "@/app/_lib/validation/validateResult";
import {approvalStatus, draftGone, draftGoneNote, draftLetters, NO_DRAFT, NOTHING_APPROVED, placeLastPublished, PUBLISHED_ROUND, publishNumbers, RoundStatus, roundStatusOf, roundsToApprove, roundsToDiscard, roundsToPublish} from "@/app/_lib/roundStatus";
import {Slot} from "@/app/_lib/locations";
import {DraftNight, DraftRound} from "@/app/_interfaces/round";

// Upravljanje ligom · Skica: approving, publishing and discarding a night's rounds (the rules are in
// _lib/roundStatus.ts). A round is a round number on a night, one Round row per table; every change takes the league's
// lock, as round creation and the admin's table edits do. A round not published yet is Skica A, B, C… and gets its
// number when it is published. On a night played at two places (LOCATIONS_PLAN.md) each place has its own Skica and
// publishes on its own: every call takes the place (slot), null on a one-place night.

type Tx = Prisma.TransactionClient;

const isoDate = (d: Date) => d.toISOString().slice(0, 10);

const lockLeague = (tx: Tx, leagueId: number) => tx.$executeRaw`SELECT pg_advisory_xact_lock(${leagueId})`;

// Every table of the league's rounds on a night, at one of its places (slot null: a one-place night)
const nightTables = (leagueId: number, date: string, slot: Slot | null) => ({
  leagueRounds: {some: {league_id: leagueId}},
  round_date: nightValue(date),
  round_number: {not: null},
  location_slot: slot,
});

// A night's rounds in order with their tables and status (the Skica view of the place); null when the league has none
// there that night
export async function getDraftNight(leagueId: number, date: string, slot: Slot | null = null): Promise<DraftNight | null> {
  const tables = await prisma.round.findMany({
    where: nightTables(leagueId, date, slot),
    orderBy: [{round_number: "asc"}, {table_number: "asc"}, {id: "asc"}],
    select: {
      id: true,
      round_number: true,
      table_number: true,
      smoking_table: true,
      status: true,
      published_at: true,
      draft_order: true,
      team1: {select: {team_id: true, team_name: true}},
      team2: {select: {team_id: true, team_name: true}},
    },
  });
  if (tables.length === 0) return null;
  // tonight's teams of the Skica that aren't here any more (DECISIONS 121)
  const waiting = tables.filter((t) => t.status !== "PUBLISHED");
  const gone = await notHereTonight(leagueId, date, waiting.flatMap((t) => [t.team1.team_id, t.team2.team_id]));

  const byNumber = new Map<number, typeof tables>();
  for (const t of tables) byNumber.set(t.round_number!, [...(byNumber.get(t.round_number!) ?? []), t]);
  const letters = draftLetters(Array.from(byNumber, ([roundNumber, list]) => ({roundNumber, status: roundStatusOf(list), draftOrder: list[0].draft_order})));
  const rounds = Array.from(byNumber, ([roundNumber, list]): DraftRound => {
    const published = list.map((t) => t.published_at?.getTime() ?? 0).reduce((a, b) => Math.max(a, b), 0);
    return {
      roundNumber,
      letter: letters.get(roundNumber) ?? null,
      status: roundStatusOf(list),
      publishedAt: published ? new Date(published).toISOString() : null,
      id: list[0].id,
      tables: list.map((t) => ({
        id: t.id,
        table: t.table_number,
        smoking: t.smoking_table,
        team1: {id: t.team1.team_id, name: teamLabel(t.team1.team_id, t.team1.team_name)},
        team2: {id: t.team2.team_id, name: teamLabel(t.team2.team_id, t.team2.team_name)},
      })),
    };
  });
  return {date, slot, rounds, gone};
}

export type RoundApproval = {leagueId: number; date: string; roundNumber: number; status: RoundStatus};

// "Odobri" (approve) or taking it back (approve = false) for the round a table belongs to: every table of the round
// changes. A published round stays as it is (InvalidResultError).
export async function setRoundApproval(roundId: number, approve: boolean): Promise<RoundApproval> {
  return prisma.$transaction(async (tx) => {
    const link = await tx.leagueRound.findFirst({where: {round_id: roundId}, select: {league_id: true}});
    if (!link) throw new NotFoundError("Kolo ne postoji.");
    await lockLeague(tx, link.league_id);
    // read after the lock, so a publish or discard that just ran is seen
    const table = await tx.round.findUnique({where: {id: roundId}, select: {round_number: true, round_date: true, location_slot: true}});
    if (!table || table.round_number == null || table.round_date == null) throw new NotFoundError("Kolo ne postoji.");

    const date = isoDate(table.round_date);
    const tables = await tx.round.findMany({
      where: {...nightTables(link.league_id, date, table.location_slot as Slot | null), round_number: table.round_number},
      select: {id: true, status: true},
    });
    const next = approvalStatus(roundStatusOf(tables), approve);
    if ("error" in next) throw new InvalidResultError(next.error);
    await tx.round.updateMany({
      where: {id: {in: tables.filter((t) => t.status !== "PUBLISHED").map((t) => t.id)}},
      data: {status: next.status},
    });
    return {leagueId: link.league_id, date, roundNumber: table.round_number, status: next.status};
  });
}

// "Odobri sva": every draft round of the night is approved at once (one request, so a phone on a weak connection
// doesn't stop halfway); approved and published rounds stay. Returns the round numbers approved (none: nothing was
// left to approve). A night without rounds not published yet is NotFoundError (NO_DRAFT).
export async function approveNight(leagueId: number, date: string, slot: Slot | null = null): Promise<{rounds: number[]}> {
  return prisma.$transaction(async (tx) => {
    await lockLeague(tx, leagueId);
    const tables = await tx.round.findMany({where: nightTables(leagueId, date, slot), select: {id: true, round_number: true, status: true}});
    if (roundsToDiscard(tables).length === 0) throw new NotFoundError(NO_DRAFT);
    const drafts = roundsToApprove(tables);
    if (drafts.length) await tx.round.updateMany({where: {id: {in: drafts.map((t) => t.id)}}, data: {status: "APPROVED"}});
    return {rounds: roundNumbers(drafts)};
  });
}

// "Objavi odobrena kola": the night's approved rounds are published at once; drafts stay drafts. The published ones are
// numbered after the league's last published round in their letter order, so there is no gap for a draft left out
// (publishNumbers). At one place of a two-place night they are numbered after the league's last published round
// before this night, or after the place's own published ones tonight: both places share the night's Kolo numbers
// (Kartaš 7, 8, 9 and Lanterna 7, 8; placeLastPublished). A bye table is closed (2:0) as soon as it is created, so its
// team's season row is counted again now that the round counts. Returns the round numbers published.
export async function publishNight(leagueId: number, date: string, slot: Slot | null = null): Promise<{rounds: number[]; publishedAt: string}> {
  return prisma.$transaction(
    async (tx) => {
      await lockLeague(tx, leagueId);
      // and the arrivals', so a team's Ipak otkazujemo or Odlazimo is either before Objavi (and stops it below) or
      // after it (and is then a leave, as once a Kolo is out: DECISIONS 119.8)
      await lockArrivals(tx, leagueId);
      const tables = await tx.round.findMany({
        where: nightTables(leagueId, date, slot),
        select: {id: true, round_number: true, status: true, open: true, team1_id: true, team2_id: true, draft_order: true, team1: {select: {team_name: true}}, team2: {select: {team_name: true}}},
      });
      const approved = roundsToPublish(tables);
      if (approved.length === 0) throw new InvalidResultError(NOTHING_APPROVED);
      // a team that isn't here any more on a night with Potvrda dolaska is moved (Uredi stolove) before it goes out
      // (Bela's DECISIONS 121; Treseta has no bans on league nights, so no ban check here)
      const gone = await notHereTonight(leagueId, date, approved.flatMap((t) => [t.team1_id, t.team2_id]), tx);
      if (gone.length > 0) {
        const named = [{status: "APPROVED" as const, tables: approved.map((t) => ({team1: {id: t.team1_id, name: t.team1.team_name}, team2: {id: t.team2_id, name: t.team2.team_name}}))}];
        throw new InvalidResultError(`Skica se ne može objaviti. ${draftGoneNote(draftGone(named, gone).names)}`);
      }

      const last = slot == null ? await lastPublished(tx, leagueId) : await placeLast(tx, leagueId, date, slot);
      const waiting = new Map<number, typeof tables>();
      for (const t of roundsToDiscard(tables)) waiting.set(t.round_number!, [...(waiting.get(t.round_number!) ?? []), t]);
      const numbers = publishNumbers(
        Array.from(waiting, ([roundNumber, list]) => ({roundNumber, status: roundStatusOf(list), draftOrder: list[0].draft_order})),
        last
      );

      const now = new Date();
      const published: number[] = [];
      for (const [from, list] of Array.from(waiting)) {
        const to = numbers.get(from)!;
        const publish = roundStatusOf(list) === "APPROVED";
        if (publish) published.push(to);
        if (!publish && to === from) continue;
        await tx.round.updateMany({
          where: {id: {in: list.map((t) => t.id)}},
          data: publish ? {round_number: to, status: "PUBLISHED", published_at: now, draft_order: null} : {round_number: to},
        });
      }
      await recalcTeamScores(
        tx,
        leagueId,
        approved.filter((t) => !t.open).flatMap((t) => [t.team1_id, t.team2_id])
      );
      return {rounds: published.sort((a, b) => a - b), publishedAt: now.toISOString()};
    },
    {timeout: 30000}
  );
}

// "Odbaci skicu": deletes the night's rounds that aren't published, with what is stored at their tables (a bye table's
// matches); published rounds stay. Nothing unpublished is counted in the standings, so they don't change. Returns the
// round numbers deleted and how many tables they had.
export async function discardDraft(leagueId: number, date: string, slot: Slot | null = null): Promise<{rounds: number[]; tables: number}> {
  return prisma.$transaction(
    async (tx) => {
      await lockLeague(tx, leagueId);
      const tables = roundsToDiscard(
        await tx.round.findMany({where: nightTables(leagueId, date, slot), select: {id: true, round_number: true, status: true}})
      );
      if (tables.length === 0) throw new NotFoundError(NO_DRAFT);

      const ids = tables.map((t) => t.id);
      await tx.ongoingMatch.deleteMany({where: {round_id: {in: ids}}});
      await tx.match.deleteMany({where: {round_id: {in: ids}}});
      await tx.round.deleteMany({where: {id: {in: ids}}});
      return {rounds: roundNumbers(tables), tables: tables.length};
    },
    {timeout: 30000}
  );
}

// The league's last published round number (0: none yet)
async function lastPublished(tx: Tx, leagueId: number): Promise<number> {
  const last = await tx.round.aggregate({_max: {round_number: true}, where: {leagueRounds: {some: {league_id: leagueId}}, ...PUBLISHED_ROUND}});
  return last._max.round_number ?? 0;
}

// What a place of a two-place night numbers its next published Kolo after: the league's last published round before
// the night, or the place's own last one tonight
async function placeLast(tx: Tx, leagueId: number, date: string, slot: Slot): Promise<number> {
  const night = nightValue(date);
  const [before, tonight] = await Promise.all([
    tx.round.aggregate({_max: {round_number: true}, where: {leagueRounds: {some: {league_id: leagueId}}, ...PUBLISHED_ROUND, round_date: {lt: night}}}),
    tx.round.findMany({where: {...nightTables(leagueId, date, slot), ...PUBLISHED_ROUND}, select: {round_number: true}}),
  ]);
  return placeLastPublished(before._max.round_number ?? 0, tonight.map((t) => t.round_number!));
}

function roundNumbers(tables: {round_number: number | null}[]): number[] {
  return Array.from(new Set(tables.map((t) => t.round_number!))).sort((a, b) => a - b);
}
