import {NextRequest, NextResponse} from "next/server";
import {STATUS} from "@/app/_lib/statusCodes";
import {requireUser} from "@/app/_lib/service/auth/requireUser";
import {errorResponse} from "@/app/_lib/apiErrors";
import {restartMiVi} from "@/app/_lib/service/blok/series";

// Restart on Mi · Vi's scorepad: the partija from 0 : 0 again (the player's own Mi · Vi)
export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  try {
    await restartMiVi(auth.user);
    return new NextResponse(null, {status: STATUS.NoContent});
  } catch (error) {
    return errorResponse(error, "Partija nije krenula ispočetka.");
  }
}
