import {errorResponse} from "@/app/_lib/apiErrors";
import {requireUser} from "@/app/_lib/service/auth/requireUser";
import {listPlayers} from "@/app/_lib/service/players/directory";
import {STATUS} from "@/app/_lib/statusCodes";
import {NextRequest, NextResponse} from "next/server";

export const dynamic = "force-dynamic";

// Igrači for a signed-in player: the active players with their teams and rating, to read (no phone, role or editing;
// the admin's list is /api/admin/players)
export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;

  try {
    return NextResponse.json(await listPlayers(auth.user), {status: STATUS.OK});
  } catch (error) {
    return errorResponse(error, "Igrači se nisu učitali.");
  }
}
