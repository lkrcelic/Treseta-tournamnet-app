import {errorResponse} from "@/app/_lib/apiErrors";
import {isDbId} from "@/app/_lib/helpers/query/dbId";
import {NightListRequestValidation} from "@/app/_interfaces/leagueArrival";
import {requireAdmin} from "@/app/_lib/service/auth/requireUser";
import {assertNovoKoloOpen, changeNightList} from "@/app/_lib/service/league/arrival";
import {leagueExists} from "@/app/_lib/service/league/leagues";
import {STATUS} from "@/app/_lib/statusCodes";
import {NextRequest, NextResponse} from "next/server";

const leagueNotFound = () => NextResponse.json({error: "Liga ne postoji."}, {status: STATUS.NotFound});

// Novo kolo's Dodaj and Makni (DECISIONS 147): these teams go on tonight's list or off it, from the next Kolo. Answers
// with tonight's arrivals, as GET /arrivals.
export async function POST(request: NextRequest, {params}: {params: {id: string}}) {
  const auth = await requireAdmin(request);
  if (auth.response) return auth.response;

  const leagueId = Number(params.id);
  if (!isDbId(leagueId)) return leagueNotFound();
  try {
    if (!(await leagueExists(leagueId))) return leagueNotFound();
    const {team_ids, on} = NightListRequestValidation.parse(await request.json());
    // not before the night's Okupljanje (DECISIONS 153)
    await assertNovoKoloOpen(leagueId);
    return NextResponse.json(await changeNightList(leagueId, team_ids, on), {status: STATUS.OK});
  } catch (error) {
    return errorResponse(error, "Popis večeri nije spremljen.");
  }
}
