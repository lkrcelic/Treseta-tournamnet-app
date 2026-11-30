import {NextRequest, NextResponse} from "next/server";
import {STATUS} from "@/app/_lib/statusCodes";
import {requireUser} from "@/app/_lib/service/auth/requireUser";
import {errorResponse, lookupErrorResponse} from "@/app/_lib/apiErrors";
import {blokTeams} from "@/app/_lib/service/blok/reads";
import {createOwnTeam} from "@/app/_lib/service/team/createOwn";
import {parseNewTeam} from "@/app/_interfaces/blok";
import {TEAM_NAME_TAKEN} from "@/app/_interfaces/team";
import {Prisma} from "@prisma/client";

// read on every request (the session, or the day's saying), never at build time
export const dynamic = "force-dynamic";

// Ekipe iz aplikacije: the player's teams, the other teams that can play, and how each pair stands in Blok
export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  try {
    return NextResponse.json(await blokTeams(auth.user), {status: STATUS.OK});
  } catch (error) {
    return lookupErrorResponse(error, "Ekipe se nisu učitale.");
  }
}

// Kreiraj ekipu: the player's own team with a partner who has an account (answer 7), in no league
export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  try {
    const {name, partnerId} = parseNewTeam(await request.json());
    const team = await createOwnTeam(auth.user, name, partnerId);
    return NextResponse.json({id: team.team_id, name: team.team_name}, {status: STATUS.OK});
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({error: TEAM_NAME_TAKEN}, {status: STATUS.BadRequest});
    }
    return errorResponse(error, "Ekipa nije napravljena.");
  }
}
