import {NextRequest, NextResponse} from "next/server";
import {STATUS} from "@/app/_lib/statusCodes";
import {requireUser} from "@/app/_lib/service/auth/requireUser";
import {errorResponse} from "@/app/_lib/apiErrors";
import {nextMiVi} from "@/app/_lib/service/blok/series";

// Nova partija on Mi · Vi's win screen: the next partija of the same serija (the player's own Mi · Vi)
export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  try {
    await nextMiVi(auth.user);
    return new NextResponse(null, {status: STATUS.NoContent});
  } catch (error) {
    return errorResponse(error, "Partija nije započeta.");
  }
}
