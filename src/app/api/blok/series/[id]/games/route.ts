import {NextRequest, NextResponse} from "next/server";
import {STATUS} from "@/app/_lib/statusCodes";
import {requireUser} from "@/app/_lib/service/auth/requireUser";
import {errorResponse} from "@/app/_lib/apiErrors";
import {nextTeamGame} from "@/app/_lib/service/blok/series";
import {idFrom, SERIES_NOT_FOUND} from "@/app/_lib/service/blok/core";
import {parseLineup} from "@/app/_interfaces/blok";

// Nova partija of a team serija with who plays it (any player of either team, answer 23); a serija with an unfinished
// partija goes on with that one
export async function POST(request: NextRequest, {params}: {params: {id: string}}) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  try {
    const seriesId = idFrom(params.id, SERIES_NOT_FOUND);
    const players = parseLineup(await request.json());
    return NextResponse.json({gameId: await nextTeamGame(auth.user, seriesId, players)}, {status: STATUS.OK});
  } catch (error) {
    return errorResponse(error, "Partija nije započeta.");
  }
}
