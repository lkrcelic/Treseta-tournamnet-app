import type {AdminPlayerRow} from "@/app/_interfaces/player";
import {adminPlayerRows} from "@/app/_lib/players/admin";
import type {Viewer} from "@/app/_lib/players/privacy";
import {prisma} from "@/app/_lib/prisma";
import {PLAYER_PHOTO, photoContext} from "@/app/_lib/service/players/photos";

// Igrači for every signed-in player (Zajednica on the phone, the user 29.11.: "give them those pages, no editing"): the
// players whose accounts are active, each with the name, the public username (#88), the rating, their teams and the
// photo the viewer may see. Nothing an admin's list has more (the phone, the role, when the account was made).
export async function listPlayers(viewer: Viewer): Promise<AdminPlayerRow[]> {
  const [players, photos] = await Promise.all([
    prisma.player.findMany({
      where: {deleted_at: null, active: true},
      select: {
        id: true,
        first_name: true,
        last_name: true,
        username: true,
        active: true,
        rating: true,
        ...PLAYER_PHOTO,
        teamPlayers: {select: {team: {select: {team_id: true, team_name: true}}}},
      },
    }),
    photoContext(viewer),
  ]);
  return adminPlayerRows(
    players.map(({teamPlayers, photo_updated_at, photo_visibility, ...p}) => ({
      ...p,
      teams: teamPlayers.map((tp) => tp.team),
      photo_url: photos.player({id: p.id, photo_updated_at, photo_visibility}),
    }))
  );
}
