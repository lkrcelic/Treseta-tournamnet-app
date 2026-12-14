import {errorResponse} from "@/app/_lib/apiErrors";
import {isDbId} from "@/app/_lib/helpers/query/dbId";
import {isSlot} from "@/app/_lib/locations";
import {LeagueArrivalsRequestValidation} from "@/app/_interfaces/leagueArrival";
import {requireAdmin} from "@/app/_lib/service/auth/requireUser";
import {assertNovoKoloOpen, leagueArrivals, setArrivals} from "@/app/_lib/service/league/arrival";
import {leagueExists} from "@/app/_lib/service/league/leagues";
import {STATUS} from "@/app/_lib/statusCodes";
import {NextRequest, NextResponse} from "next/server";

// A new response each time: a response body can only be sent once
const leagueNotFound = () => NextResponse.json({error: "Liga ne postoji."}, {status: STATUS.NotFound});
const NO_STORE = {"Cache-Control": "no-store"};

// Novo kolo (DECISIONS #73, 146, 153): its night's window ({window: null}: no start time, so only the admin confirms),
// when it opens and every team that came, asked again while the admin is on Novo kolo; ?slot=1|2: only that place's teams on a
// two-place night
export async function GET(request: NextRequest, {params}: {params: {id: string}}) {
  const auth = await requireAdmin(request);
  if (auth.response) return auth.response;

  const leagueId = Number(params.id);
  if (!isDbId(leagueId)) return leagueNotFound();
  try {
    if (!(await leagueExists(leagueId))) return leagueNotFound();
    const slotParam = Number(request.nextUrl.searchParams.get("slot"));
    return NextResponse.json(await leagueArrivals(leagueId, new Date(), undefined, isSlot(slotParam) ? slotParam : undefined), {status: STATUS.OK, headers: NO_STORE});
  } catch (error) {
    return errorResponse(error, "Dolasci se nisu učitali.");
  }
}

// The admin's buttons there, from the night's Okupljanje (DECISIONS 153): these teams are here (Potvrdi dolazak, Vrati
// ekipu) or not (Otišli)
export async function POST(request: NextRequest, {params}: {params: {id: string}}) {
  const auth = await requireAdmin(request);
  if (auth.response) return auth.response;

  const leagueId = Number(params.id);
  if (!isDbId(leagueId)) return leagueNotFound();
  try {
    if (!(await leagueExists(leagueId))) return leagueNotFound();
    const {team_ids, here, slot} = LeagueArrivalsRequestValidation.parse(await request.json());
    // not before the night's Okupljanje (DECISIONS 153)
    await assertNovoKoloOpen(leagueId);
    return NextResponse.json(await setArrivals(leagueId, team_ids, here, new Date(), slot), {status: STATUS.OK});
  } catch (error) {
    return errorResponse(error, "Nije spremljeno.");
  }
}
