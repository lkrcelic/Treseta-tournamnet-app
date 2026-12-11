import {NextRequest, NextResponse} from "next/server";
import {STATUS} from "@/app/_lib/statusCodes";
import {generateGroupedRoundPairings, generateMultipleRoundPairings} from "@/app/_lib/matching/multipleRoundMatching";
import {getLeagueTeamsWithScores} from "@/app/_lib/helpers/query/leagueScores";
import {REPEAT_MATCHUPS, RoundCreateRequestValidation} from "@/app/_interfaces/round";
import {requireAdmin} from "@/app/_lib/service/auth/requireUser";
import {DraftWaitingError, insertRoundBatch, pairsPlayedToday, tonightDraftTables} from "@/app/_lib/service/round/insertPairRounds";
import {DRAFT_WAITING} from "@/app/_lib/roundStatus";
import {errorResponse} from "@/app/_lib/apiErrors";
import {conferenceGroups, conferenceLookup} from "@/app/_lib/conferences";
import {getLeagueConferences} from "@/app/_lib/service/league/conferences";
import {seatRounds} from "@/app/_lib/matching/smokingTables";
import {smokingSetup} from "@/app/_lib/service/round/smoking";
import {teamSmokers} from "@/app/_lib/service/team/smokers";
import {teamAverageAges} from "@/app/_lib/service/team/ages";
import {assertHereTonight} from "@/app/_lib/service/league/arrival";

// the pairing stops searching after a few seconds; this leaves room for the database around it
export const maxDuration = 30;

export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth.response) return auth.response;

  try {
    const body = await request.json();
    const parsed = RoundCreateRequestValidation.parse(body);
    const {league_id, present_teams} = parsed;
    // the place of a two-place night they are for (null: one place); its teams are checked when they are saved
    const slot = parsed.location_slot ?? null;
    // tonight's rounds still waiting in Skica (at that place) are published or discarded first (checked again when
    // they are saved)
    if ((await tonightDraftTables(league_id, undefined, slot)) > 0) throw new DraftWaitingError();
    // a Kolo is made only of the teams that are here (Bela's DECISIONS 146; no league bans in Treseta)
    await assertHereTonight(league_id, present_teams);
    const numberOfRounds = parsed.numberOfRounds ?? 3;
    const windowSize = parsed.windowSize ?? 8;

    const teamsWithScores = await getLeagueTeamsWithScores(league_id);
    // the average age is the pairing's weakest factor: it only decides between otherwise equal pairings
    const ages = await teamAverageAges(present_teams);
    const filteredTeams = teamsWithScores
      .filter((team) => present_teams.includes(team.id))
      .map((team) => ({...team, average_age: ages.get(team.id) ?? null}));

    // "Only within conferences": every conference is paired on its own (a league without conferences ignores it)
    const conferences = parsed.withinConferences ? conferenceLookup(await getLeagueConferences(league_id)) : null;

    // the pairing rejects impossible settings (odd window, more rounds than teams, too few teams in a conference, ...)
    // with an InvalidResultError: a 400
    const playedToday = await pairsPlayedToday(league_id);
    const options = {windowSize, numberOfRounds, playedToday};
    const plan = conferences?.conferences.length
      ? generateGroupedRoundPairings(conferenceGroups(filteredTeams, conferences), options)
      : generateMultipleRoundPairings(filteredTeams, options);

    // the admin decides: create them anyway, or try again with a bigger window
    if (plan.repeats.length > 0 && !parsed.allowRepeats) {
      return NextResponse.json(
        {
          error: "Neke ekipe bi se večeras srele dvaput.",
          code: REPEAT_MATCHUPS,
          repeats: plan.repeats.map((p) => [p.teamOne.name, p.teamTwo.name]),
        },
        {status: STATUS.Conflict}
      );
    }

    // smoking tables only decide where a pair sits; a page from before them sends none and keeps the league's ones
    const smokingTables = parsed.smoking_tables;
    const smokers = await teamSmokers(filteredTeams.map((t) => t.id));
    const setup = smokingTables?.length ? await smokingSetup(league_id, smokingTables, smokers) : null;
    const seated = seatRounds(plan.rounds, setup);

    // drafts until an admin publishes them (Upravljanje ligom · Skica)
    const {firstRoundNumber, date} = await insertRoundBatch(seated, league_id, {smokers, tables: smokingTables}, slot);

    return NextResponse.json({round_number: firstRoundNumber, date}, {status: STATUS.Created});
  } catch (error) {
    if (error instanceof DraftWaitingError) {
      return NextResponse.json({error: error.message, code: DRAFT_WAITING}, {status: STATUS.Conflict});
    }
    return errorResponse(error, "Kolo nije napravljeno.");
  }
}
