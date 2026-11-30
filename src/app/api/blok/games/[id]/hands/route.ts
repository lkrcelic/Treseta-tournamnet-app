import {NextRequest, NextResponse} from "next/server";
import {STATUS} from "@/app/_lib/statusCodes";
import {requireUser} from "@/app/_lib/service/auth/requireUser";
import {errorResponse} from "@/app/_lib/apiErrors";
import {addBlokHand} from "@/app/_lib/service/blok/games";
import {GAME_NOT_FOUND, idFrom} from "@/app/_lib/service/blok/core";
import {parseHandAdd} from "@/app/_interfaces/blok";

// Upiši igru: a hand of the partija (a player of its serija); 409 hands_changed when another phone saved one meanwhile
export async function POST(request: NextRequest, {params}: {params: {id: string}}) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  try {
    const gameId = idFrom(params.id, GAME_NOT_FOUND);
    const {hand, expectedHands} = parseHandAdd(await request.json());
    await addBlokHand(auth.user, gameId, hand, expectedHands);
    return new NextResponse(null, {status: STATUS.NoContent});
  } catch (error) {
    return errorResponse(error, "Igra nije spremljena.");
  }
}
