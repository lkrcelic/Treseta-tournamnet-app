import {NextRequest, NextResponse} from "next/server";
import {STATUS} from "@/app/_lib/statusCodes";
import {requireUser} from "@/app/_lib/service/auth/requireUser";
import {lookupErrorResponse} from "@/app/_lib/apiErrors";
import {GAME_NOT_FOUND, gameView, idFrom} from "@/app/_lib/service/blok/core";

// read on every request (the session, or the day's saying), never at build time
export const dynamic = "force-dynamic";

// A partija on the scorepad and its win screen: its hands, its serija's tally and stats (a player of the serija)
export async function GET(request: NextRequest, {params}: {params: {id: string}}) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  try {
    return NextResponse.json(await gameView(idFrom(params.id, GAME_NOT_FOUND), auth.user), {status: STATUS.OK});
  } catch (error) {
    return lookupErrorResponse(error, "Partija se nije učitala.");
  }
}
