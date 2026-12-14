import {Prisma} from "@prisma/client";
import {CreateRoundDraft} from "@/app/_lib/createRoundDraft";
import {prisma} from "@/app/_lib/prisma";
import {novoKoloOf} from "@/app/_lib/service/league/arrival";

// The admin's Novo kolo for the league's Novo kolo night (tonight's, or before the Okupljanje on a day the league doesn't
// play its next night: DECISIONS 154); null when they haven't changed anything for it (a draft of an earlier night
// doesn't count). slot: the place of a two-place night (1 or 2), 0 on a one-place night.
export async function getCreateRoundDraft(playerId: number, leagueId: number, now: Date = new Date(), slot = 0): Promise<CreateRoundDraft | null> {
  const row = await prisma.createRoundDraft.findUnique({where: {player_id_league_id_slot: {player_id: playerId, league_id: leagueId, slot}}});
  if (!row || row.night.toISOString().slice(0, 10) !== (await novoKoloOf(leagueId, now)).night) return null;
  return {rounds: row.rounds, window_size: row.window_size, smoking_on: row.smoking_on, smoking_tables: row.smoking_tables};
}

// Saves it for Novo kolo's night, over the admin's draft of an earlier night. Returns false when the league doesn't exist.
export async function saveCreateRoundDraft(playerId: number, leagueId: number, draft: CreateRoundDraft, now: Date = new Date(), slot = 0): Promise<boolean> {
  const {rounds, window_size, smoking_on, smoking_tables} = draft;
  const data = {night: new Date(`${(await novoKoloOf(leagueId, now)).night}T00:00:00.000Z`), rounds, window_size, smoking_on, smoking_tables};
  try {
    await prisma.createRoundDraft.upsert({
      where: {player_id_league_id_slot: {player_id: playerId, league_id: leagueId, slot}},
      create: {player_id: playerId, league_id: leagueId, slot, ...data},
      update: data,
    });
    return true;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") return false;
    throw error;
  }
}
