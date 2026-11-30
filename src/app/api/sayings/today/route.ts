import {NextResponse} from "next/server";
import {STATUS} from "@/app/_lib/statusCodes";
import {lookupErrorResponse} from "@/app/_lib/apiErrors";
import {sayingOfTheDay} from "@/app/_lib/service/blok/sayings";

// read on every request (the session, or the day's saying), never at build time
export const dynamic = "force-dynamic";

// Izreka dana, for everyone (answer 41); null while none is approved
export async function GET() {
  try {
    return NextResponse.json(await sayingOfTheDay(), {status: STATUS.OK});
  } catch (error) {
    return lookupErrorResponse(error, "Izreka se nije učitala.");
  }
}
