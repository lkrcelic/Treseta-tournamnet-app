import {NextRequest, NextResponse} from "next/server";
import {STATUS} from "@/app/_lib/statusCodes";
import {requireUser} from "@/app/_lib/service/auth/requireUser";
import {errorResponse, lookupErrorResponse} from "@/app/_lib/apiErrors";
import {homeSeries} from "@/app/_lib/service/blok/reads";
import {startTeamSeries} from "@/app/_lib/service/blok/series";
import {parseNewSeries} from "@/app/_interfaces/blok";

// read on every request (the session, or the day's saying), never at build time
export const dynamic = "force-dynamic";

// Trešeta blok's home: every serija of the logged-in player (their Mi · Vi and their teams'), REDESIGN_PLAN.md package 5
export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  try {
    return NextResponse.json(await homeSeries(auth.user), {status: STATUS.OK});
  } catch (error) {
    return lookupErrorResponse(error, "Serije se nisu učitale.");
  }
}

// Ekipe iz aplikacije → Započni igru: a new serija of the player's team against another, with its first partija
// (a player of team1, checked by startTeamSeries)
export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  try {
    const gameId = await startTeamSeries(auth.user, parseNewSeries(await request.json()));
    return NextResponse.json({gameId}, {status: STATUS.OK});
  } catch (error) {
    return errorResponse(error, "Serija nije započeta.");
  }
}
