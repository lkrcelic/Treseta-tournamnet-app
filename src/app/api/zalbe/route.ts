import {NextRequest, NextResponse} from "next/server";
import {STATUS} from "@/app/_lib/statusCodes";
import {requireUser} from "@/app/_lib/service/auth/requireUser";
import {errorResponse, lookupErrorResponse} from "@/app/_lib/apiErrors";
import {createComplaint, myComplaints} from "@/app/_lib/service/zalbe/complaints";
import {parseNewComplaint} from "@/app/_interfaces/zalbe";

// read on every request (the session), never at build time
export const dynamic = "force-dynamic";

// Moje žalbe (Knjiga žalbi): the logged-in player's own complaints
export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  try {
    return NextResponse.json(await myComplaints(auth.user), {status: STATUS.OK});
  } catch (error) {
    return lookupErrorResponse(error, "Žalbe se nisu učitale.");
  }
}

// Nova žalba: a title and the first message, for the admin
export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  try {
    return NextResponse.json(await createComplaint(auth.user, parseNewComplaint(await request.json())), {status: STATUS.Created});
  } catch (error) {
    return errorResponse(error, "Žalba nije poslana.");
  }
}
