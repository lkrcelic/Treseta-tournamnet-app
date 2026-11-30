import {prisma} from "@/app/_lib/prisma";
import {Team} from "@prisma/client";
import {TEAM_NAME_TAKEN} from "@/app/_interfaces/team";
import {InvalidResultError} from "@/app/_lib/validation/validateResult";
import type {Viewer} from "@/app/_lib/players/privacy";
import {insertTeam} from "./create";
import {teamNameTaken} from "./update";

// A player's own new team (REDESIGN_PLAN.md answer 7): the player and a partner with an account, made in Trešeta blok's
// Kreiraj ekipu (answer 25; the tournament sign-up makes one the same way). It joins no league; admins and organizers
// keep the admin's Nova ekipa for any team.
export async function createOwnTeam(viewer: Viewer, name: string, partnerId: number): Promise<Team> {
  const teamName = name.trim();
  if (partnerId === viewer.id) throw new InvalidResultError("Odaberi suigrača.");
  if (await teamNameTaken(teamName)) throw new InvalidResultError(TEAM_NAME_TAKEN);
  return prisma.$transaction(async (tx) => {
    const partner = await tx.player.findFirst({where: {id: partnerId, deleted_at: null, active: true}, select: {id: true}});
    if (!partner) throw new InvalidResultError("Suigrač mora imati račun u aplikaciji.");
    return insertTeam(tx, {team_name: teamName, players: [viewer.id, partner.id], league_id: null}, viewer.id, null);
  });
}
