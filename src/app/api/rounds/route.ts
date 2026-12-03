import {NextRequest, NextResponse} from "next/server";
import {STATUS} from "@/app/_lib/statusCodes";
import {prisma} from "@/app/_lib/prisma";
import {requireUser} from "@/app/_lib/service/auth/requireUser";
import {PUBLISHED_ROUND} from "@/app/_lib/roundStatus";
import {roundsQuery} from "@/app/_lib/roundsQuery";
import {errorResponse} from "@/app/_lib/apiErrors";
import {photoContext, TEAM_PHOTO} from "@/app/_lib/service/players/photos";

// A night's tables (Dnevni poredak, the menu's live dot): published rounds only, for admins too (their drafts are on
// Upravljanje ligom · Skica). Each team comes with its photo_url for the tables' avatars (only a photo the viewer may
// see; null = the team's letter). Only for a night, a league or a team (roundsQuery, #97).
export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  try {
    const query = roundsQuery(request.nextUrl.searchParams);
    if ("error" in query) {
      return NextResponse.json({error: query.error}, {status: STATUS.BadRequest});
    }

    const rounds = await prisma.round.findMany({
      where: {...query.where, ...PUBLISHED_ROUND},
      include: {
        team1: {
          select: {
            team_id: true,
            team_name: true,
            ...TEAM_PHOTO,
          },
        },
        team2: {
          select: {
            team_id: true,
            team_name: true,
            ...TEAM_PHOTO,
          },
        },
        // the night's tables: the scores of the match being played and of the finished ones (a closed table shows
        // each team's point difference, as the standings count it)
        ...(query.withScores
          ? {
              ongoingMatches: {select: {id: true, player_pair1_score: true, player_pair2_score: true}},
              matches: {select: {player_pair1_score: true, player_pair2_score: true}},
            }
          : {}),
      },
      orderBy: [
        {round_number: 'asc'},
        {id: 'asc'}
      ],
      take: query.take,
    });

    const photos = await photoContext(auth.user);
    const team = <T extends {team_id: number; team_name: string; photo_updated_at: Date | null; photo_visibility: Parameters<typeof photos.team>[0]["photo_visibility"]}>(t: T) => ({
      team_id: t.team_id,
      team_name: t.team_name,
      photo_url: photos.team(t),
    });

    return NextResponse.json(
      rounds.map((r) => ({...r, team1: team(r.team1), team2: team(r.team2)})),
      {status: STATUS.OK}
    );
  } catch (error) {
    return errorResponse(error, "Kola se nisu učitala.");
  }
}
