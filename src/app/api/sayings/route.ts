import {NextRequest, NextResponse} from "next/server";
import {STATUS} from "@/app/_lib/statusCodes";
import {requireUser} from "@/app/_lib/service/auth/requireUser";
import {errorResponse} from "@/app/_lib/apiErrors";
import {sendSaying} from "@/app/_lib/service/blok/sayings";
import {parseSaying} from "@/app/_interfaces/blok";

// Nova izreka (a logged-in player, answer 41): it waits for an admin's approval
export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  try {
    await sendSaying(auth.user, parseSaying(await request.json()));
    return new NextResponse(null, {status: STATUS.NoContent});
  } catch (error) {
    return errorResponse(error, "Izreka nije poslana.");
  }
}
