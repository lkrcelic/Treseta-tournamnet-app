import {NextRequest, NextResponse} from "next/server";
import {STATUS} from "@/app/_lib/statusCodes";
import {lookupErrorResponse} from "@/app/_lib/apiErrors";
import {publicSeries} from "@/app/_lib/service/blok/reads";

// read on every request (the session, or the day's saying), never at build time
export const dynamic = "force-dynamic";

// A serija's public Ukupno (answer 9): no login, by its unguessable id
export async function GET(_request: NextRequest, {params}: {params: {publicId: string}}) {
  try {
    return NextResponse.json(await publicSeries(params.publicId), {status: STATUS.OK});
  } catch (error) {
    return lookupErrorResponse(error, "Rezultat se nije učitao.");
  }
}
