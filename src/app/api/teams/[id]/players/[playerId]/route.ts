import {NextRequest, NextResponse} from "next/server";
import {forbiddenResponse, requireUser} from "@/app/_lib/service/auth/requireUser";
import {can} from "@/app/_lib/auth/permissions";
import {STATUS} from "@/app/_lib/statusCodes";
import {errorResponse} from "@/app/_lib/apiErrors";
import {removePlayerFromTeam} from "@/app/_lib/service/team/addPlayer";

// Take a player out of a team. An admin or organizer (team.edit) takes anyone out; a player takes only themselves out
// (Izađi iz ekipe, issue 119): a teammate may put anyone in the team, so nobody stays in one without wanting to. The team
// keeps its results; the player just no longer plays for it.
export async function DELETE(request: NextRequest, {params}: {params: {id: string; playerId: string}}) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  const playerId = Number(params.playerId);
  if (playerId !== auth.user.id && !can(auth.user, "team.edit")) return forbiddenResponse();

  try {
    const removed = await removePlayerFromTeam(Number(params.id), playerId);
    if (!removed) {
      return NextResponse.json({error: "Igrač nije u ovoj ekipi."}, {status: STATUS.NotFound});
    }
    return new NextResponse(null, {status: STATUS.NoContent});
  } catch (error) {
    return errorResponse(error, "Igrač nije uklonjen iz ekipe.");
  }
}
