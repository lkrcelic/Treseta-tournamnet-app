import {NextResponse} from "next/server";
import {mapLocations} from "@/app/_lib/service/location/locations";
import {STATUS} from "@/app/_lib/statusCodes";

export const dynamic = "force-dynamic";

// Karta (Zajednica, REDESIGN_PLAN.md package 4): the places that have coordinates. Public, as the places on a league's
// nights and a tournament's page are.
export async function GET() {
  try {
    return NextResponse.json(await mapLocations(), {status: STATUS.OK});
  } catch (error) {
    console.error(error);
    return NextResponse.json({error: "Karta se nije učitala."}, {status: STATUS.ServerError});
  }
}
