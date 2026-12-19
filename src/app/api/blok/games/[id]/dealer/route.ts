import {NextRequest, NextResponse} from "next/server";
import {STATUS} from "@/app/_lib/statusCodes";
import {requireUser} from "@/app/_lib/service/auth/requireUser";
import {errorResponse} from "@/app/_lib/apiErrors";
import {setBlokDealing} from "@/app/_lib/service/blok/games";
import {GAME_NOT_FOUND, idFrom} from "@/app/_lib/service/blok/core";
import {parseDealing} from "@/app/_interfaces/blok";

// Tko miješa sljedeću igru? (a player of its serija): who deals the next hand of the partija and the serija's direction
export async function PUT(request: NextRequest, {params}: {params: {id: string}}) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  try {
    const {dealer, dealDir} = parseDealing(await request.json());
    await setBlokDealing(auth.user, idFrom(params.id, GAME_NOT_FOUND), dealer, dealDir);
    return new NextResponse(null, {status: STATUS.NoContent});
  } catch (error) {
    return errorResponse(error, "Miješač nije spremljen.");
  }
}
