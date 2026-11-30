import {NextRequest, NextResponse} from "next/server";
import {requireUser} from "@/app/_lib/service/auth/requireUser";
import {STATUS} from "@/app/_lib/statusCodes";
import {errorResponse} from "@/app/_lib/apiErrors";
import {TeamPlayerAddValidation} from "@/app/_interfaces/team";
import {addPlayerToTeam} from "@/app/_lib/service/team/addPlayer";
import {can} from "@/app/_lib/auth/permissions";
import {prisma} from "@/app/_lib/prisma";
import {isDbId} from "@/app/_lib/helpers/query/dbId";

const TEAMMATES_ADD = "Igrače u ekipu dodaju njezini igrači.";

// Add a teammate: an admin or organizer to any team (team.edit), a player of the team to their own team (REDESIGN_PLAN.md
// answer 16, on the team's page: answer 39). Adding someone who is already in the team is a no-op.
export async function POST(request: NextRequest, {params}: {params: {id: string}}) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;

  try {
    const teamId = Number(params.id);
    if (!can(auth.user, "team.edit")) {
      const member = isDbId(teamId) && (await prisma.teamPlayer.findUnique({where: {team_id_player_id: {team_id: teamId, player_id: auth.user.id}}}));
      if (!member) return NextResponse.json({error: TEAMMATES_ADD}, {status: STATUS.Forbidden});
    }
    const {player_id} = TeamPlayerAddValidation.parse(await request.json());
    const created = await addPlayerToTeam(teamId, player_id);
    return NextResponse.json(created, {status: STATUS.OK});
  } catch (error) {
    return errorResponse(error, "Igrač nije dodan u ekipu.");
  }
}
