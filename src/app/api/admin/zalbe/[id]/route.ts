import {NextRequest, NextResponse} from "next/server";
import {STATUS} from "@/app/_lib/statusCodes";
import {requireCan} from "@/app/_lib/service/auth/requireUser";
import {errorResponse} from "@/app/_lib/apiErrors";
import {resolveComplaint} from "@/app/_lib/service/zalbe/complaints";
import {idFrom} from "@/app/_lib/service/blok/core";
import {COMPLAINT_NOT_FOUND} from "@/app/_lib/zalbe/rules";
import {parseComplaintStatus} from "@/app/_interfaces/zalbe";

// Označi kao riješenu (the admin's)
export async function PATCH(request: NextRequest, {params}: {params: {id: string}}) {
  const auth = await requireCan(request, "complaint.manage");
  if (auth.response) return auth.response;
  try {
    const id = idFrom(params.id, COMPLAINT_NOT_FOUND);
    parseComplaintStatus(await request.json());
    await resolveComplaint(auth.user, id);
    return new NextResponse(null, {status: STATUS.NoContent});
  } catch (error) {
    return errorResponse(error, "Žalba nije spremljena.");
  }
}
