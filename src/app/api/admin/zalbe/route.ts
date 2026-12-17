import {NextRequest, NextResponse} from "next/server";
import {STATUS} from "@/app/_lib/statusCodes";
import {requireCan} from "@/app/_lib/service/auth/requireUser";
import {lookupErrorResponse} from "@/app/_lib/apiErrors";
import {allComplaints} from "@/app/_lib/service/zalbe/complaints";

export const dynamic = "force-dynamic";

// Žalbe (the admin's): every player's complaints
export async function GET(request: NextRequest) {
  const auth = await requireCan(request, "complaint.manage");
  if (auth.response) return auth.response;
  try {
    return NextResponse.json(await allComplaints(auth.user), {status: STATUS.OK});
  } catch (error) {
    return lookupErrorResponse(error, "Žalbe se nisu učitale.");
  }
}
