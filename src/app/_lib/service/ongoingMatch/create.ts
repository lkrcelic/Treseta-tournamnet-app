import {prisma} from "@/app/_lib/prisma";
import {OngoingMatch} from "@prisma/client";
import {CreateOngoingMatchRequest} from "@/app/_interfaces/match";
import {InvalidResultError} from "@/app/_lib/validation/validateResult";
import {lockRound, roundPlayedMessage} from "@/app/_lib/service/round/finish";
import {ROUND_NOT_PUBLISHED} from "@/app/_lib/roundStatus";
import {matchClock} from "@/app/_lib/service/match/timeLimit";

export async function createOngoingMatch(createRequest: CreateOngoingMatchRequest): Promise<OngoingMatch> {
    return prisma.$transaction(async (tx) => {
        // The round lock makes simultaneous "Start Game" taps from several phones end up in the same match
        const round = await lockRound(tx, createRequest.round_id);
        if (!round) {
            throw new InvalidResultError("Runda ne postoji.");
        }
        // nobody plays a round before it is published
        if (round.status !== "PUBLISHED") {
            throw new InvalidResultError(ROUND_NOT_PUBLISHED);
        }

        const existingOngoingMatch = await tx.ongoingMatch.findFirst({
            where: {round_id: createRequest.round_id},
            orderBy: {id: "desc"},
        });
        if (existingOngoingMatch) {
            return existingOngoingMatch;
        }

        if (!round.open) {
            throw new InvalidResultError("Ova runda je već završena.");
        }
        const playedMatches = await tx.match.count({where: {round_id: createRequest.round_id}});
        if (playedMatches >= round.matches_per_round) {
            throw new InvalidResultError(roundPlayedMessage(round.matches_per_round));
        }

        // set here rather than by the columns' CURRENT_DATE / CURRENT_TIME defaults, which use the database's time
        // zone while both are read back as UTC (after local midnight the date would be a day off)
        const now = new Date();
        const ongoingMatch = await tx.ongoingMatch.create({
            // Vrijeme partije: the match's own clock, from the table's minutes (its league's, unless the table has its own).
            // The target is the table's (41, or a tournament's 51), never the client's (Bela's issue 140)
            data: {
                round_id: createRequest.round_id,
                score_threshold: round.score_threshold,
                match_date: now,
                start_time: now,
                ...(await matchClock(tx, createRequest.round_id, now)),
            },
        });

        await tx.round.update({
            where: {id: createRequest.round_id},
            data: {active: true},
        });

        return ongoingMatch;
    });
}
