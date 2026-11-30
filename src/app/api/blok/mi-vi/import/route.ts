import {NextRequest, NextResponse} from "next/server";
import {STATUS} from "@/app/_lib/statusCodes";
import {requireUser} from "@/app/_lib/service/auth/requireUser";
import {errorResponse} from "@/app/_lib/apiErrors";
import {importMiVi} from "@/app/_lib/service/blok/series";

// A guest's Mi · Vi from the phone, at the first Blok visit after logging in (answer 42): checked hand by hand, it
// replaces the player's Mi · Vi
export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  try {
    await importMiVi(auth.user, await request.json());
    return new NextResponse(null, {status: STATUS.NoContent});
  } catch (error) {
    return errorResponse(error, "Mi · Vi nije spremljen.");
  }
}
