import assert from "node:assert/strict";
import {after, before, test} from "node:test";
import {prisma} from "@/app/_lib/prisma";
import {CreateOngoingMatchRequestValidation} from "@/app/_interfaces/match";
import {createOngoingMatch} from "@/app/_lib/service/ongoingMatch/create";
import {finishOngoingMatch} from "@/app/_lib/service/match/finishOngoingMatch";
import {MATCH_THRESHOLD} from "@/app/_lib/game/scoring";

// A match is played to its table's target (Bela's issue 140; Treseta: a league table's 41, MATCH_THRESHOLD, or a
// tournament's 41 or 51, tested in tournamentTarget): whatever score_threshold the body of POST /api/ongoing-matches
// carries, the started match and the next one of its table are stored with the table's. Run with
// `npm run test:db` on a throwaway database (it adds its own league and teams and removes them afterwards).

const tag = `mt${Date.now()}`;
let leagueId = 0;
const teams: number[] = [];

before(async () => {
  const league = await prisma.league.create({data: {league_name: `${tag} liga`}});
  leagueId = league.league_id;
  for (const name of ["A", "B", "C", "D"]) {
    const team = await prisma.team.create({data: {team_name: `${tag} ${name}`}});
    teams.push(team.team_id);
    await prisma.leagueTeam.create({data: {league_id: leagueId, team_id: team.team_id}});
  }
});

after(async () => {
  // both tables' round_id is ON DELETE SET NULL, so the matches go first
  const ofLeague = {round: {leagueRounds: {some: {league_id: leagueId}}}};
  await prisma.ongoingMatch.deleteMany({where: ofLeague});
  await prisma.match.deleteMany({where: ofLeague});
  await prisma.round.deleteMany({where: {leagueRounds: {some: {league_id: leagueId}}}});
  await prisma.league.delete({where: {league_id: leagueId}});
  await prisma.team.deleteMany({where: {team_id: {in: teams}}});
  await prisma.$disconnect();
});

async function publishedRound(team1: number, team2: number) {
  return prisma.round.create({
    data: {team1_id: team1, team2_id: team2, status: "PUBLISHED", published_at: new Date(), leagueRounds: {create: {league_id: leagueId}}},
  });
}

// what the route does with a request body: parse it, then start the match
async function startFromBody(body: unknown) {
  return createOngoingMatch(CreateOngoingMatchRequestValidation.parse(body));
}

test("a player who sends score_threshold 1 still starts a match to 41, and the table's second match is to 41 too", async () => {
  const round = await publishedRound(teams[0], teams[1]);
  const match = await startFromBody({round_id: round.id, score_threshold: 1});
  assert.equal(match.score_threshold, MATCH_THRESHOLD);

  // one hand's worth of points no longer wins the match (Treseta's winner comes from the hands)
  await prisma.ongoingResult.create({data: {match_id: match.id, team1_game_points: 11, team2_game_points: 0, custom: false}});
  await prisma.ongoingMatch.update({where: {id: match.id}, data: {player_pair1_score: 11, player_pair2_score: 0}});
  await assert.rejects(finishOngoingMatch(match.id), {name: "InvalidResultError", message: `Nijedna ekipa još nije došla do ${MATCH_THRESHOLD}.`});

  await prisma.ongoingResult.create({data: {match_id: match.id, team1_game_points: 35, team2_game_points: 20, custom: true}});
  await prisma.ongoingMatch.update({where: {id: match.id}, data: {player_pair1_score: 46, player_pair2_score: 20}});
  const finished = await finishOngoingMatch(match.id);
  assert.ok(finished.nextOngoingMatchId);
  const next = await prisma.ongoingMatch.findUniqueOrThrow({where: {id: finished.nextOngoingMatchId}});
  assert.equal(next.score_threshold, MATCH_THRESHOLD);
});

test("a huge score_threshold is ignored as well, and so is a request without one", async () => {
  const huge = await startFromBody({round_id: (await publishedRound(teams[2], teams[3])).id, score_threshold: 100000});
  assert.equal(huge.score_threshold, MATCH_THRESHOLD);
  const none = await startFromBody({round_id: (await publishedRound(teams[3], teams[2])).id});
  assert.equal(none.score_threshold, MATCH_THRESHOLD);
});
