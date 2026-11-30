import {NextRequest, NextResponse} from "next/server";
import {STATUS} from "@/app/_lib/statusCodes";
import {requireUser} from "@/app/_lib/service/auth/requireUser";
import {lookupErrorResponse} from "@/app/_lib/apiErrors";
import {blokLineup} from "@/app/_lib/service/blok/reads";
import {idFrom, SERIES_NOT_FOUND} from "@/app/_lib/service/blok/core";
import {TEAM_NOT_FOUND} from "@/app/_lib/service/blok/series";

// read on every request (the session, or the day's saying), never at build time
export const dynamic = "force-dynamic";

// Tko igra ovu partiju?: both teams' players and who is suggested, for a serija (?serija=) or a new one of two teams
// (?ekipa1=&ekipa2=; the player is in ekipa1)
export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  try {
    const q = new URL(request.url).searchParams;
    const serija = q.get("serija");
    const query = serija
      ? {seriesId: idFrom(serija, SERIES_NOT_FOUND)}
      : {team1Id: idFrom(q.get("ekipa1") ?? "", TEAM_NOT_FOUND), team2Id: idFrom(q.get("ekipa2") ?? "", TEAM_NOT_FOUND)};
    return NextResponse.json(await blokLineup(auth.user, query), {status: STATUS.OK});
  } catch (error) {
    return lookupErrorResponse(error, "Igrači se nisu učitali.");
  }
}
