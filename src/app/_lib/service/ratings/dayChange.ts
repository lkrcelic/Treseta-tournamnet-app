import {prisma} from "@/app/_lib/prisma";

// The player's rating change over a day (a league night or a tournament's day), from the rating history the replay
// writes at every round close; null when the day isn't rated for the player (yet). night: "YYYY-MM-DD" or the day's Date.
// For Početna's Kraj večeri and Kraj turnira.
export async function ratingChangeOn(playerId: number, night: string | Date): Promise<number | null> {
  const day = typeof night === "string" ? new Date(`${night}T00:00:00.000Z`) : night;
  const row = await prisma.playerRatingHistory.findUnique({where: {player_id_night: {player_id: playerId, night: day}}, select: {change: true}});
  return row?.change ?? null;
}
