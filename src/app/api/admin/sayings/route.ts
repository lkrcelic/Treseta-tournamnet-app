import {NextRequest, NextResponse} from "next/server";
import {STATUS} from "@/app/_lib/statusCodes";
import {requireCan} from "@/app/_lib/service/auth/requireUser";
import {lookupErrorResponse} from "@/app/_lib/apiErrors";
import {adminSayings} from "@/app/_lib/service/blok/sayings";

// read on every request (the session, or the day's saying), never at build time
export const dynamic = "force-dynamic";

// Izreke (the admin's, answer 40): the sayings waiting, then those decided
export async function GET(request: NextRequest) {
  const auth = await requireCan(request, "saying.manage");
  if (auth.response) return auth.response;
  try {
    return NextResponse.json(await adminSayings(), {status: STATUS.OK});
  } catch (error) {
    return lookupErrorResponse(error, "Izreke se nisu učitale.");
  }
}
