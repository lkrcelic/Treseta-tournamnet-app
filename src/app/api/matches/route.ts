// src/app/api/matches/route.ts

import {NextRequest, NextResponse} from "next/server";
import {STATUS} from "@/app/_lib/statusCodes";
import {MatchRequestValidation} from "@/app/_interfaces/match";
import {finishOngoingMatch, MatchAlreadyFinishedError} from "@/app/_lib/service/match/finishOngoingMatch";
import {canPlayRound, notYourRoundResponse, requireUser} from "@/app/_lib/service/auth/requireUser";
import {getRoundIdOfOngoingMatch} from "@/app/_lib/service/ongoingMatch/getRoundId";
import {errorResponse} from "@/app/_lib/apiErrors";
import {afterTableClosed} from "@/app/_lib/service/tournament/kola";

// Finishes an ongoing match. Responds with what happens next:
// {roundId, roundFinished, nextOngoingMatchId} - either the next match to play or the finished round.
export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;

  try {
    const req_data = await request.json();
    const ongoingMatchId = MatchRequestValidation.parse(req_data);

    const roundId = await getRoundIdOfOngoingMatch(ongoingMatchId);
    if (roundId === undefined) {
      return NextResponse.json({error: new MatchAlreadyFinishedError().message}, {status: STATUS.Conflict});
    }
    if (!(await canPlayRound(auth.user, roundId))) {
      return notYourRoundResponse();
    }

    const outcome = await finishOngoingMatch(ongoingMatchId);
    // the last table of a tournament's Kolo: the next Kolo's draft for the admin
    if (outcome.roundFinished) await afterTableClosed(outcome.roundId);

    return NextResponse.json(outcome, {status: STATUS.OK});
  } catch (error) {
    if (error instanceof MatchAlreadyFinishedError) {
      return NextResponse.json({error: error.message}, {status: STATUS.Conflict});
    }
    return errorResponse(error, "Meč nije završen.");
  }
}
