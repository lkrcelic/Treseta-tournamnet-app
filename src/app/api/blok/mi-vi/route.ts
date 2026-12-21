import {NextRequest, NextResponse} from "next/server";
import {STATUS} from "@/app/_lib/statusCodes";
import {requireUser} from "@/app/_lib/service/auth/requireUser";
import {errorResponse, lookupErrorResponse} from "@/app/_lib/apiErrors";
import {getMiVi, startMiVi} from "@/app/_lib/service/blok/series";
import {parseSettings} from "@/app/_interfaces/blok";

// read on every request (the session, or the day's saying), never at build time
export const dynamic = "force-dynamic";

// The logged-in player's Mi · Vi (answer 8: on the server for them) and its partija on the scorepad; null without one.
// ?rezultat=1: its last finished partija instead, for the win screen Blok's row opens (null while none is finished).
export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  try {
    const which = request.nextUrl.searchParams.get("rezultat") === "1" ? "result" : "current";
    return NextResponse.json(await getMiVi(auth.user, which), {status: STATUS.OK});
  } catch (error) {
    return lookupErrorResponse(error, "Mi · Vi se nije učitao.");
  }
}

// Mi · Vi from Nova partija: a new serija from 0 : 0, replacing the old one (answer 36)
export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  try {
    const {target, declarations, matchEnd, dealDir} = parseSettings(await request.json());
    await startMiVi(auth.user, target, declarations, dealDir, matchEnd);
    return new NextResponse(null, {status: STATUS.NoContent});
  } catch (error) {
    return errorResponse(error, "Mi · Vi nije započet.");
  }
}
