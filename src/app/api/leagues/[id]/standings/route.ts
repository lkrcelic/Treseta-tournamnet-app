import {NextRequest, NextResponse} from "next/server";
import {STATUS} from "@/app/_lib/statusCodes";
import {lookupErrorResponse} from "@/app/_lib/apiErrors";
import {getLeagueStandingsWithMovement} from "@/app/_lib/service/league/getStandings";
import {isDbId} from "@/app/_lib/helpers/query/dbId";
import {getAuthorizedUser} from "@/app/_lib/service/auth/getAuthorizedUser";
import {teamPhotoUrls} from "@/app/_lib/service/players/photos";

// Ukupni poredak: {standings, showMovement, movementSince}, every row with its +/− since the league's previous night
// (see getLeagueStandingsWithMovement), and each team's photo_url (the photos the viewer may see; a guest none). Public:
// a league's Ukupni poredak is open to read without an account (the user, 30.11.: Pozovi društvo shares it).
// ?date=YYYY-MM-DD: the table as it was after that night (Dnevni poredak's Ukupni poredak on that night); any other
// value is left out, as Dnevni poredak's own read leaves it.
export async function GET(request: NextRequest, {params}: { params: { id: string } }) {
  const viewer = await getAuthorizedUser(request);
  const leagueId = Number(params.id);
  // an id the database can't hold (also a malformed one) doesn't exist either
  if (!isDbId(leagueId)) return NextResponse.json({error: "Liga ne postoji."}, {status: STATUS.NotFound});

  try {
    const date = request.nextUrl.searchParams.get("date");
    const standings = await getLeagueStandingsWithMovement(leagueId, date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null);
    const photos = await teamPhotoUrls(viewer, standings.standings.map((s) => s.team_id));

    return NextResponse.json(
      {...standings, standings: standings.standings.map((s) => ({...s, photo_url: photos.get(s.team_id) ?? null}))},
      {status: STATUS.OK, headers: {"Cache-Control": "private, no-store"}}
    );
  } catch (error) {
    return lookupErrorResponse(error, "Poredak se nije učitao.");
  }
}
