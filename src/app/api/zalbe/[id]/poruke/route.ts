import {NextRequest, NextResponse} from "next/server";
import {STATUS} from "@/app/_lib/statusCodes";
import {requireUser} from "@/app/_lib/service/auth/requireUser";
import {errorResponse} from "@/app/_lib/apiErrors";
import {sendMessage} from "@/app/_lib/service/zalbe/complaints";
import {idFrom} from "@/app/_lib/service/blok/core";
import {COMPLAINT_NOT_FOUND} from "@/app/_lib/zalbe/rules";
import {parseComplaintMessage} from "@/app/_interfaces/zalbe";

// A message in an open complaint: from its author, or from the admin (complaint.manage)
export async function POST(request: NextRequest, {params}: {params: {id: string}}) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  try {
    await sendMessage(auth.user, idFrom(params.id, COMPLAINT_NOT_FOUND), parseComplaintMessage(await request.json()));
    return new NextResponse(null, {status: STATUS.NoContent});
  } catch (error) {
    return errorResponse(error, "Poruka nije poslana.");
  }
}
