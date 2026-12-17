import {NextRequest, NextResponse} from "next/server";
import {STATUS} from "@/app/_lib/statusCodes";
import {requireUser} from "@/app/_lib/service/auth/requireUser";
import {lookupErrorResponse} from "@/app/_lib/apiErrors";
import {complaintThread} from "@/app/_lib/service/zalbe/complaints";
import {idFrom} from "@/app/_lib/service/blok/core";
import {COMPLAINT_NOT_FOUND} from "@/app/_lib/zalbe/rules";

export const dynamic = "force-dynamic";

// One complaint with its messages: its author's (opening it reads the admin's answers) or the admin's
export async function GET(request: NextRequest, {params}: {params: {id: string}}) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  try {
    return NextResponse.json(await complaintThread(auth.user, idFrom(params.id, COMPLAINT_NOT_FOUND)), {status: STATUS.OK});
  } catch (error) {
    return lookupErrorResponse(error, "Žalba se nije učitala.");
  }
}
