import {NextRequest, NextResponse} from "next/server";
import {STATUS} from "@/app/_lib/statusCodes";
import {requireCan} from "@/app/_lib/service/auth/requireUser";
import {errorResponse} from "@/app/_lib/apiErrors";
import {decideSaying, SAYING_NOT_FOUND} from "@/app/_lib/service/blok/sayings";
import {idFrom} from "@/app/_lib/service/blok/core";
import {parseSayingDecision} from "@/app/_interfaces/blok";

// Odobri / Odbij a saying (the admin's)
export async function PATCH(request: NextRequest, {params}: {params: {id: string}}) {
  const auth = await requireCan(request, "saying.manage");
  if (auth.response) return auth.response;
  try {
    const id = idFrom(params.id, SAYING_NOT_FOUND);
    const status = parseSayingDecision(await request.json());
    await decideSaying(auth.user, id, status);
    return new NextResponse(null, {status: STATUS.NoContent});
  } catch (error) {
    return errorResponse(error, "Izreka nije spremljena.");
  }
}
