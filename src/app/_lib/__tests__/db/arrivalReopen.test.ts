import assert from "node:assert/strict";
import {after, before, test} from "node:test";
import {prisma} from "@/app/_lib/prisma";
import {MATCH_THRESHOLD} from "@/app/_lib/game/scoring";
import {createTournament, getTournamentDetail, updateTournament} from "@/app/_lib/service/tournament/tournaments";
import {adminAddTeam} from "@/app/_lib/service/tournament/entries";
import {adminSetArrival} from "@/app/_lib/service/tournament/day";
import {makeKoloDraft, publishKolo} from "@/app/_lib/service/tournament/kola";
import {syncTournament} from "@/app/_lib/service/tournament/clock";
import {leagueDateString, leagueMoment} from "@/app/_lib/dates";
import {TournamentRequest} from "@/app/_interfaces/tournament";
import {playoffDefaults} from "@/app/_lib/tournamentFormat";

// Potvrda dolaska that closed because the tournament was saved with a date already past (Adventski turnir on production,
// 15.12.2026: made with a wrong date, put right to 20.12. in Podaci, and it kept saying "Potvrda dolaska zatvorena" with
// its sign-ups closed). Podaci that move Početak back into the future before Kolo 1 undo the start time's switch: the
// sign-ups open, the teams it left inactive play, the waiting list is in sign-up order again, and on another date Tu smo
// and Otišla start over (on the same date the teams that came stay confirmed and those that left stay out). A
// tournament made for a later day stays open when it is read; one whose Kolo 1 is out stays as it is. Run with `npm run test:db` on a throwaway database with the migrations applied. Never point it at production.

const tag = `ar${Date.now()}`;
const tournaments: number[] = [];
const players: number[] = [];
const teams: number[] = [];
let organizer = 0;

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const lastWeek = day(-7);
const inAWeek = day(7);
const inTwoWeeks = day(14);

function request(over: Partial<TournamentRequest> = {}): TournamentRequest {
  return {
    name: `${tag} turnir`,
    date: inAWeek,
    gathering_time: "15:00",
    start_time: "15:30",
    location_id: null,
    rounds: 5,
    matches_per_round: 1,
    declarations: true,
    // Treseta's Igra se do and Kraj partije
    score_threshold: MATCH_THRESHOLD,
    match_end: "S_OVIM_DOSTA",
    max_teams: 2,
    entry_fee: 20,
    rules_url: null,
    prizes: [],
    game_minutes: 30,
    auto_publish: false,
    open_signups: false,
    hide_entries: false,
    organizer_phone: "+385 91 000 0001",
    ...over,
  };
}

// the Adventski turnir as it was made: Švicarac + playoff 8 with a repasaž, 40 teams at most
const swissPlayoff = {format: "SWISS_PLAYOFF" as const, playoff_size: 8, repechage: true, repechage_fee: 10, ...playoffDefaults(8), max_teams: 40};

async function make(over: Partial<TournamentRequest> = {}) {
  const id = await createTournament(request(over), organizer);
  tournaments.push(id);
  return id;
}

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

const tournamentOf = (id: number) => prisma.tournament.findUniqueOrThrow({where: {tournament_id: id}, select: {arrival_closed_at: true, registrations_open: true}});

// left: Otišla (the admin's Otišli, or Odlazimo)
const entriesOf = async (id: number) =>
  Object.fromEntries(
    (await prisma.tournamentTeam.findMany({where: {tournament_id: id}, select: {team_id: true, status: true, active: true, arrived_at: true, left_at: true}})).map((e) => [
      e.team_id,
      {status: e.status, active: e.active, arrived: e.arrived_at != null, left: e.left_at != null},
    ]),
  );

// what the tournament's page and the admin's card read (Potvrda dolaska do … / zatvorena u …)
const dayPhase = async (id: number) => (await getTournamentDetail(id, null)).day?.phase;

before(async () => {
  organizer = await player("organizator", "ORGANIZER");
});

after(async () => {
  const rounds = await prisma.tournamentRound.findMany({where: {tournament_id: {in: tournaments}}, select: {round_id: true}});
  const ids = rounds.map((r) => r.round_id);
  await prisma.ongoingMatch.deleteMany({where: {round_id: {in: ids}}});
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

test("a tournament made for a later day keeps Potvrda dolaska ahead and its sign-ups open when it is read", async () => {
  const id = await make(swissPlayoff);
  await syncTournament(id, {force: true});
  assert.deepEqual(await tournamentOf(id), {arrival_closed_at: null, registrations_open: true});
  assert.equal(await dayPhase(id), "before");
});

test("a tournament saved with a past date, then moved to a later day in Podaci, opens again: sign-ups and Potvrda dolaska", async () => {
  const id = await make({...swissPlayoff, date: lastWeek});
  // the admin's page reads it at once: the start time has passed, so the switch runs
  await syncTournament(id, {force: true});
  const closed = await tournamentOf(id);
  assert.notEqual(closed.arrival_closed_at, null);
  assert.equal(closed.registrations_open, false);

  await updateTournament(id, request({...swissPlayoff, date: inAWeek}));
  assert.deepEqual(await tournamentOf(id), {arrival_closed_at: null, registrations_open: true});
  assert.equal(await dayPhase(id), "before");
  // and the next read leaves it open
  await syncTournament(id, {force: true});
  assert.deepEqual(await tournamentOf(id), {arrival_closed_at: null, registrations_open: true});
});

test("moving the date undoes what the switch did to the teams: all play again, the waiting list is by sign-up time, Tu smo and Otišla start over", async () => {
  const [a, b, c, g] = [await team("A"), await team("B"), await team("C"), await team("G")];
  const id = await make();
  for (const t of [a, b, c, g]) await adminAddTeam(id, t);
  // max 2: A and B are in, C and G wait; C has come (Označi dolazak), A and B haven't, G was marked Otišli
  await adminSetArrival(id, c, true);
  await adminSetArrival(id, g, false);
  // a wrong date typed in Podaci: the start time has passed, the switch runs
  await updateTournament(id, request({date: lastWeek}));
  await syncTournament(id, {force: true});
  assert.deepEqual(await entriesOf(id), {
    [a]: {status: "REGISTERED", active: false, arrived: false, left: false},
    [b]: {status: "REGISTERED", active: false, arrived: false, left: false},
    [c]: {status: "REGISTERED", active: true, arrived: true, left: false},
    [g]: {status: "WAITING", active: true, arrived: false, left: true},
  });

  await updateTournament(id, request({date: inAWeek}));
  assert.deepEqual(await entriesOf(id), {
    [a]: {status: "REGISTERED", active: true, arrived: false, left: false},
    [b]: {status: "REGISTERED", active: true, arrived: false, left: false},
    [c]: {status: "WAITING", active: true, arrived: false, left: false},
    [g]: {status: "WAITING", active: true, arrived: false, left: false},
  });
  assert.deepEqual(await tournamentOf(id), {arrival_closed_at: null, registrations_open: true});
});

test("a later Početak on the same date opens Potvrda dolaska again, keeps the teams that came confirmed and those that left out", async () => {
  const [d, e, f] = [await team("D"), await team("E"), await team("F")];
  const id = await make({date: inTwoWeeks, max_teams: 3});
  for (const t of [d, e, f]) await adminAddTeam(id, t);
  // on that day D came (Označi dolazak), E didn't, F was marked Otišli; then 15:30 passes and the switch runs
  await adminSetArrival(id, d, true);
  await adminSetArrival(id, f, false);
  await syncTournament(id, {force: true, now: new Date(leagueMoment(inTwoWeeks, "15:30").getTime() + 60_000)});
  assert.deepEqual(await entriesOf(id), {
    [d]: {status: "REGISTERED", active: true, arrived: true, left: false},
    [e]: {status: "REGISTERED", active: false, arrived: false, left: false},
    [f]: {status: "REGISTERED", active: false, arrived: false, left: true},
  });
  assert.equal((await tournamentOf(id)).registrations_open, false);

  await updateTournament(id, request({date: inTwoWeeks, max_teams: 3, gathering_time: "16:00", start_time: "16:30"}));
  assert.deepEqual(await entriesOf(id), {
    [d]: {status: "REGISTERED", active: true, arrived: true, left: false},
    [e]: {status: "REGISTERED", active: true, arrived: false, left: false},
    [f]: {status: "REGISTERED", active: false, arrived: false, left: true},
  });
  assert.deepEqual(await tournamentOf(id), {arrival_closed_at: null, registrations_open: true});
});

test("Podaci saved after Kolo 1 went out before Početak leave the switch as it ran", {skip: new Intl.DateTimeFormat("en-GB", {timeZone: "Europe/Zagreb", hour: "2-digit", minute: "2-digit", hourCycle: "h23"}).format(new Date()) >= "23:58"}, async () => {
  const [h, i, j] = [await team("H"), await team("I"), await team("J")];
  // on its day, Početak at 23:59 still to come (a Kolo goes out only on the tournament's day, DECISIONS 175)
  const onItsDay = {max_teams: 3, date: leagueDateString(), gathering_time: "00:00", start_time: "23:59"};
  const id = await make(onItsDay);
  for (const t of [h, i, j]) await adminAddTeam(id, t);
  await adminSetArrival(id, h, true);
  await adminSetArrival(id, i, true);
  // Kolo 1 goes out before Početak: the switch runs with it (J didn't come) and the tournament has started
  await makeKoloDraft(id);
  await publishKolo(id, 1);
  const started = await tournamentOf(id);
  assert.notEqual(started.arrival_closed_at, null);

  await updateTournament(id, request({...onItsDay, name: `${tag} drugo ime`}));
  assert.deepEqual(await tournamentOf(id), started);
  assert.equal((await entriesOf(id))[j].active, false);
});

test("Podaci that keep Početak in the past leave the switch as it ran", async () => {
  const id = await make({date: lastWeek});
  await syncTournament(id, {force: true});
  const closedAt = (await tournamentOf(id)).arrival_closed_at;
  assert.notEqual(closedAt, null);
  await updateTournament(id, request({date: lastWeek, name: `${tag} drugo ime`}));
  assert.deepEqual(await tournamentOf(id), {arrival_closed_at: closedAt, registrations_open: false});
});
