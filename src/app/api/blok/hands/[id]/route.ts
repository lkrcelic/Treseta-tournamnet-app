import {NextRequest, NextResponse} from "next/server";
import {STATUS} from "@/app/_lib/statusCodes";
import {requireUser} from "@/app/_lib/service/auth/requireUser";
import {errorResponse} from "@/app/_lib/apiErrors";
import {editBlokHand} from "@/app/_lib/service/blok/games";
import {idFrom} from "@/app/_lib/service/blok/core";
import {NO_SUCH_HAND} from "@/app/_lib/blok/device";
import {parseHandEdit} from "@/app/_interfaces/blok";

// A correction of a hand of a partija still being played (a player of its serija)
export async function PUT(request: NextRequest, {params}: {params: {id: string}}) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  try {
    const handId = idFrom(params.id, NO_SUCH_HAND);
    const hand = parseHandEdit(await request.json());
    await editBlokHand(auth.user, handId, hand);
    return new NextResponse(null, {status: STATUS.NoContent});
  } catch (error) {
    return errorResponse(error, "Igra nije spremljena.");
  }
}
