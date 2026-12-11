import {errorResponse} from "@/app/_lib/apiErrors";
import {DATE_FORMAT_ERROR} from "@/app/_interfaces/league";
import {isDbId} from "@/app/_lib/helpers/query/dbId";
import {isIsoDate} from "@/app/_lib/nights";
import {requireAdmin} from "@/app/_lib/service/auth/requireUser";
import {nightSelection} from "@/app/_lib/service/league/nightList";
import {STATUS} from "@/app/_lib/statusCodes";
import {NextRequest, NextResponse} from "next/server";

// Uredi večer · Tko igra ovu večer (DECISIONS 147): the night's way and list, and the league's teams in Ukupni poredak's
// order for Odaberi prvih N (admin). Spremi sends the change with the night's (PATCH ../).
export async function GET(request: NextRequest, {params}: {params: {id: string; date: string}}) {
  const auth = await requireAdmin(request);
  if (auth.response) return auth.response;
  if (!isIsoDate(params.date)) return NextResponse.json({error: DATE_FORMAT_ERROR}, {status: STATUS.BadRequest});

  try {
    const leagueId = Number(params.id);
    const selection = isDbId(leagueId) ? await nightSelection(leagueId, params.date) : null;
    if (!selection) return NextResponse.json({error: "Liga nema tu večer."}, {status: STATUS.NotFound});
    return NextResponse.json(selection, {status: STATUS.OK, headers: {"Cache-Control": "no-store"}});
  } catch (error) {
    return errorResponse(error, "Popis večeri se nije učitao.");
  }
}
