import {NextRequest, NextResponse} from "next/server";
import {STATUS} from "@/app/_lib/statusCodes";
import {requireUser} from "@/app/_lib/service/auth/requireUser";
import {errorResponse} from "@/app/_lib/apiErrors";
import {finishBlokGame} from "@/app/_lib/service/blok/games";
import {GAME_NOT_FOUND, idFrom} from "@/app/_lib/service/blok/core";

// Završi partiju (a player of its serija): won by the side its score says
export async function POST(request: NextRequest, {params}: {params: {id: string}}) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  try {
    return NextResponse.json(await finishBlokGame(auth.user, idFrom(params.id, GAME_NOT_FOUND)), {status: STATUS.OK});
  } catch (error) {
    return errorResponse(error, "Partija nije završena.");
  }
}
