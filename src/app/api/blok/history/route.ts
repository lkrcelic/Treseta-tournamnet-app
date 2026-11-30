import {NextRequest, NextResponse} from "next/server";
import {STATUS} from "@/app/_lib/statusCodes";
import {requireUser} from "@/app/_lib/service/auth/requireUser";
import {lookupErrorResponse} from "@/app/_lib/apiErrors";
import {blokHistory} from "@/app/_lib/service/blok/reads";

// read on every request (the session, or the day's saying), never at build time
export const dynamic = "force-dynamic";

// Povijest: every finished partija of the player's teams
export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  try {
    return NextResponse.json(await blokHistory(auth.user), {status: STATUS.OK});
  } catch (error) {
    return lookupErrorResponse(error, "Povijest se nije učitala.");
  }
}
