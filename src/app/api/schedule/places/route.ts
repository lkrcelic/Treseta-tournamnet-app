import {errorResponse} from "@/app/_lib/apiErrors";
import {requireUser} from "@/app/_lib/service/auth/requireUser";
import {myNightPlaces} from "@/app/_lib/service/league/nightPlaces";
import {STATUS} from "@/app/_lib/statusCodes";
import {NextRequest, NextResponse} from "next/server";

export const dynamic = "force-dynamic";

// The logged-in player's team's place on each past league night it played (Natjecanja · Završeno)
export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;

  try {
    return NextResponse.json(await myNightPlaces(auth.user), {status: STATUS.OK});
  } catch (error) {
    return errorResponse(error, "Mjesta po večerima nisu se učitala.");
  }
}
