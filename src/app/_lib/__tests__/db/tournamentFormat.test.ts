import assert from "node:assert/strict";
import {after, before, test} from "node:test";
import {prisma} from "@/app/_lib/prisma";
import {MATCH_THRESHOLD} from "@/app/_lib/game/scoring";
import {GAME_MINUTES_DEFAULT} from "@/app/_lib/gameTime";
import {createTournament, updateTournament} from "@/app/_lib/service/tournament/tournaments";
import {makeKoloDraft} from "@/app/_lib/service/tournament/kola";
import {adminAddTeam} from "@/app/_lib/service/tournament/entries";
import {adminSetArrival} from "@/app/_lib/service/tournament/day";
import {TournamentRequest, TournamentRequestValidation} from "@/app/_interfaces/tournament";
import {AUTO_PUBLISH_REPECHAGE, FORMAT_LOCKED, FORMAT_SOON_ERROR, OPEN_SIGNUPS_SWISS_ONLY, maxTeamsBelowPlayoffError, notPlayableError, playoffDefaults, PLAYOFF_ROUNDS_ERROR} from "@/app/_lib/tournamentFormat";
import {refuseUnplayable} from "@/app/_lib/service/tournament/routes";

// Format turnira (DECISIONS 157) against a real Postgres: Novi turnir stores Švicarac + playoff with its playoff and
// repasaž, a tournament made without a format is Švicarac, the database refuses a format that doesn't hold together,
// Podaci keeps the format when the form sends none and locks it once Kolo 1 is out, and Složi Kolo 1 refuses a format
// the app can't play yet. Run with `npm run test:db` and DATABASE_URL on a throwaway database with the migrations
// applied (it adds its own tournaments, teams and players and removes them afterwards). Never point it at production.

const tag = `tf${Date.now()}`;
const tournaments: number[] = [];
const players: number[] = [];
const teams: number[] = [];
let organizer = 0;

const inAWeek = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);

function request(over: Partial<TournamentRequest> = {}): TournamentRequest {
  return {
    name: `${tag} turnir`,
    date: inAWeek,
    gathering_time: "09:30",
    start_time: "10:00",
    location_id: null,
    rounds: 9,
    matches_per_round: 2,
    declarations: true,
    // Treseta's Igra se do and Kraj partije
    score_threshold: MATCH_THRESHOLD,
    match_end: "S_OVIM_DOSTA",
    max_teams: 64,
    entry_fee: 40,
    rules_url: null,
    prizes: [],
    game_minutes: GAME_MINUTES_DEFAULT,
    auto_publish: false,
    open_signups: false,
    hide_entries: false,
    organizer_phone: "+385 91 000 0001",
    ...over,
  };
}

// Novi turnir's design: Švicarac + playoff 16, Repasaž 10 € po ekipi, 1/8 finala 1, 1/4 3, 1/2 3, Finale 5, 3. mjesto 3
const swissPlayoff = {format: "SWISS_PLAYOFF" as const, playoff_size: 16, repechage: true, repechage_fee: 10, ...playoffDefaults(16)};

async function make(over: Partial<TournamentRequest> = {}) {
  const id = await createTournament(request(over), organizer);
  tournaments.push(id);
  return id;
}

const formatOf = (id: number) =>
  prisma.tournament.findUniqueOrThrow({
    where: {tournament_id: id},
    select: {format: true, playoff_size: true, repechage: true, repechage_fee: true, playoff_best_of: true, third_place_best_of: true},
  });

async function player(name: string, role: "PLAYER" | "ORGANIZER" = "PLAYER") {
  const p = await prisma.player.create({
    data: {first_name: tag, last_name: name, username: `${tag}${name}`.toLowerCase().slice(0, 20), password_hash: "x", email: `${tag}${name}@test.local`.toLowerCase(), player_role: role},
  });
  players.push(p.id);
  return p.id;
}

async function team(name: string) {
  const t = await prisma.team.create({data: {team_name: `${tag} ${name}`}});
  teams.push(t.team_id);
  for (const id of [await player(`${name}1`), await player(`${name}2`)]) await prisma.teamPlayer.create({data: {team_id: t.team_id, player_id: id}});
  return t.team_id;
}

before(async () => {
  organizer = await player("organizator", "ORGANIZER");
});

after(async () => {
  const rounds = await prisma.tournamentRound.findMany({where: {tournament_id: {in: tournaments}}, select: {round_id: true}});
  const ids = rounds.map((r) => r.round_id);
  await prisma.match.deleteMany({where: {round_id: {in: ids}}});
  await prisma.tournamentRound.deleteMany({where: {tournament_id: {in: tournaments}}});
  await prisma.round.deleteMany({where: {id: {in: ids}}});
  await prisma.tournamentTeam.deleteMany({where: {tournament_id: {in: tournaments}}});
  await prisma.tournament.deleteMany({where: {tournament_id: {in: tournaments}}});
  await prisma.tournament.deleteMany({where: {tournament_name: {startsWith: tag}}});
  await prisma.teamPlayer.deleteMany({where: {team_id: {in: teams}}});
  await prisma.team.deleteMany({where: {team_id: {in: teams}}});
  await prisma.player.deleteMany({where: {id: {in: players}}});
  await prisma.$disconnect();
});

test("Novi turnir stores Švicarac + playoff with its playoff and repasaž", async () => {
  const id = await make(swissPlayoff);
  assert.deepEqual(await formatOf(id), {
    format: "SWISS_PLAYOFF",
    playoff_size: 16,
    repechage: true,
    repechage_fee: 10,
    playoff_best_of: [1, 3, 3, 5],
    third_place_best_of: 3,
  });
});

test("a tournament made without a format is Švicarac, with no playoff and no repasaž", async () => {
  const id = await make();
  assert.deepEqual(await formatOf(id), {format: "SWISS", playoff_size: null, repechage: false, repechage_fee: 0, playoff_best_of: [], third_place_best_of: null});
});

test("Novi turnir refuses a playoff bigger than Najveći broj ekipa, a single Kolo, and the formats still to come", async () => {
  await assert.rejects(make({...swissPlayoff, max_teams: 12}), {message: maxTeamsBelowPlayoffError(16)});
  await assert.rejects(make({...swissPlayoff, rounds: 1}), {message: PLAYOFF_ROUNDS_ERROR});
  await assert.rejects(make({...swissPlayoff, format: "GROUPS_PLAYOFF"}), {message: FORMAT_SOON_ERROR});
  // the API's validation says the same before the service is asked
  const parsed = TournamentRequestValidation.safeParse(request({...swissPlayoff, max_teams: 12}));
  assert.equal(parsed.success, false);
  assert.deepEqual(parsed.error?.issues.map((i) => [i.path.join("."), i.message]), [["max_teams", maxTeamsBelowPlayoffError(16)]]);
});

test("the database refuses a format that doesn't hold together", async () => {
  const row = {tournament_name: `${tag} sirovo`, date: new Date(`${inAWeek}T00:00:00.000Z`)};
  const refused = (data: object) => assert.rejects(prisma.tournament.create({data: {...row, ...data}}), /check constraint|violates/i);
  // Švicarac with a playoff or a repasaž
  await refused({playoff_size: 16});
  await refused({repechage: true});
  // Švicarac + playoff without its playoff, of a size that isn't 4, 8, 16 or 32, with the games of the wrong number of rounds
  await refused({format: "SWISS_PLAYOFF"});
  await refused({...swissPlayoff, playoff_size: 12});
  await refused({...swissPlayoff, playoff_best_of: [1, 3, 5]});
  // an even number of games, or more than 9
  await refused({...swissPlayoff, playoff_best_of: [1, 3, 4, 5]});
  await refused({...swissPlayoff, third_place_best_of: 11});
  // one Kolo, a price without a repasaž, a price over 999 €
  await refused({...swissPlayoff, rounds: 1});
  await refused({...swissPlayoff, repechage: false, repechage_fee: 10});
  await refused({...swissPlayoff, repechage_fee: 1000});
  // and takes the one Novi turnir's design makes
  const ok = await prisma.tournament.create({data: {...row, ...swissPlayoff}, select: {tournament_id: true}});
  tournaments.push(ok.tournament_id);
});

test("Podaci from a form without formats keeps Švicarac + playoff; one with formats changes it before the start", async () => {
  const id = await make(swissPlayoff);
  await updateTournament(id, request({name: `${tag} preimenovan`}));
  assert.equal((await formatOf(id)).format, "SWISS_PLAYOFF");
  await assert.rejects(updateTournament(id, request({rounds: 1})), {message: PLAYOFF_ROUNDS_ERROR});

  await updateTournament(id, request({...swissPlayoff, playoff_size: 8, repechage: false, repechage_fee: 25, ...playoffDefaults(8)}));
  assert.deepEqual(await formatOf(id), {format: "SWISS_PLAYOFF", playoff_size: 8, repechage: false, repechage_fee: 0, playoff_best_of: [3, 3, 5], third_place_best_of: 3});
  // back to Švicarac: what the form still holds of the playoff is not kept
  await updateTournament(id, request({...swissPlayoff, format: "SWISS"}));
  assert.deepEqual(await formatOf(id), {format: "SWISS", playoff_size: null, repechage: false, repechage_fee: 0, playoff_best_of: [], third_place_best_of: null});
});

test("Prijave tijekom cijelog turnira stay Švicarac's and Automatska kola stay off with a repasaž, also from a form without formats", async () => {
  await assert.rejects(make({...swissPlayoff, open_signups: true}), {message: OPEN_SIGNUPS_SWISS_ONLY});
  await assert.rejects(make({...swissPlayoff, auto_publish: true}), {message: AUTO_PUBLISH_REPECHAGE});
  const id = await make(swissPlayoff);
  await assert.rejects(updateTournament(id, request({open_signups: true})), {message: OPEN_SIGNUPS_SWISS_ONLY});
  await assert.rejects(updateTournament(id, request({auto_publish: true})), {message: AUTO_PUBLISH_REPECHAGE});
  // the API's validation says the same before the service is asked
  const parsed = TournamentRequestValidation.safeParse(request({...swissPlayoff, open_signups: true, auto_publish: true}));
  assert.equal(parsed.success, false);
  assert.deepEqual(parsed.error?.issues.map((i) => [i.path.join("."), i.message]).sort(), [["auto_publish", AUTO_PUBLISH_REPECHAGE], ["open_signups", OPEN_SIGNUPS_SWISS_ONLY]]);
  // without a repasaž the Kolos may go out by themselves, but the sign-ups still close at the start; a Švicarac may
  // keep its sign-ups open
  await assert.rejects(updateTournament(id, request({...swissPlayoff, repechage: false, open_signups: true})), {message: OPEN_SIGNUPS_SWISS_ONLY});
  await updateTournament(id, request({...swissPlayoff, repechage: false, auto_publish: true}));
  await assert.rejects(updateTournament(id, request({open_signups: true})), {message: OPEN_SIGNUPS_SWISS_ONLY});
  const swiss = await make({open_signups: true, auto_publish: true});
  const rows = await prisma.tournament.findMany({where: {tournament_id: {in: [id, swiss]}}, select: {tournament_id: true, auto_publish: true, open_signups: true}, orderBy: {tournament_id: "asc"}});
  assert.deepEqual(rows.map((r) => [r.auto_publish, r.open_signups]), [[true, false], [true, true]]);
});

test("once Kolo 1 is out the format, the playoff's size and the repasaž stay, and the games of its matches still change", async () => {
  const id = await make(swissPlayoff);
  await prisma.tournament.update({where: {tournament_id: id}, data: {started_at: new Date(), registrations_open: false}});
  await assert.rejects(updateTournament(id, request({...swissPlayoff, playoff_size: 8, ...playoffDefaults(8)})), {message: FORMAT_LOCKED});
  await assert.rejects(updateTournament(id, request({...swissPlayoff, repechage_fee: 15})), {message: FORMAT_LOCKED});
  await assert.rejects(updateTournament(id, request({...swissPlayoff, format: "SWISS"})), {message: FORMAT_LOCKED});

  await updateTournament(id, request({...swissPlayoff, playoff_best_of: [1, 1, 3, 7], third_place_best_of: 1}));
  const after = await formatOf(id);
  assert.deepEqual([after.playoff_size, after.repechage_fee, after.playoff_best_of, after.third_place_best_of], [16, 10, [1, 1, 3, 7], 1]);
});

test("Složi Kolo 1's route takes Švicarac + playoff (DECISIONS 172); a format not built yet is still refused", async () => {
  const id = await make(swissPlayoff);
  for (const teamId of [await team("A"), await team("B")]) {
    assert.equal(await adminAddTeam(id, teamId), "REGISTERED");
    await adminSetArrival(id, teamId, true);
  }
  await refuseUnplayable(id);
  // Kolo 1 is drawn of the confirmed teams, all in Glavna
  assert.deepEqual(await makeKoloDraft(id), {number: 1, tables: 1, repeats: []});
  assert.equal(await prisma.tournamentRound.count({where: {tournament_id: id}}), 1);

  // Grupe + playoff can't be chosen in the form (FORMAT_SOON_ERROR); one stored anyway is not started
  const groups = await make(swissPlayoff);
  await prisma.tournament.update({where: {tournament_id: groups}, data: {format: "GROUPS_PLAYOFF", repechage: false, repechage_fee: 0}});
  await assert.rejects(refuseUnplayable(groups), {message: notPlayableError("GROUPS_PLAYOFF")});
  await assert.rejects(makeKoloDraft(groups), {message: notPlayableError("GROUPS_PLAYOFF")});
});
