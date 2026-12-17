import assert from "node:assert/strict";
import {after, before, test} from "node:test";
import {prisma} from "@/app/_lib/prisma";
import {adminAddTeam, signOff, signUp} from "@/app/_lib/service/tournament/entries";
import {adminSetArrival, arrivalAction, closeArrival, restoreTeam} from "@/app/_lib/service/tournament/day";
import {makeKoloDraft, publishKolo} from "@/app/_lib/service/tournament/kola";
import {getAdminTournament} from "@/app/_lib/service/tournament/tournaments";
import {BYE_TEAM_ID} from "@/app/_lib/bye";

// Turnir · Prijave as one table (DECISIONS 148) against a real Postgres: Obrisane prijave (the admin's bin and the
// team's own Odjavi, Vrati prijavu, a new sign-up), and the admin's Otišli before the start time, after its switch
// and once Kolo 1 is out, with Vrati ekipu each time; the team's own Odlazimo shows as Otišla too. Run with
// `npm run test:db` and DATABASE_URL on a throwaway database with the migrations applied (it adds its own tournaments,
// teams and players and removes them afterwards). Never point it at production.

const tag = `tp${Date.now()}`;
const tournaments: number[] = [];
const teams: number[] = [];
const players: number[] = [];

const day = (offset: number) => new Date(`${new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10)}T00:00:00.000Z`);

async function player(name: string) {
  const p = await prisma.player.create({
    data: {first_name: tag, last_name: name, username: `${tag}${name}`.toLowerCase().slice(0, 20), password_hash: "x", email: `${tag}${name}@test.local`.toLowerCase(), player_role: "PLAYER"},
  });
  players.push(p.id);
  return p.id;
}

async function team(name: string, playerIds: number[]) {
  const t = await prisma.team.create({data: {team_name: `${tag} ${name}`}});
  teams.push(t.team_id);
  for (const id of playerIds) await prisma.teamPlayer.create({data: {team_id: t.team_id, player_id: id}});
  return t.team_id;
}

// a week ahead, so the start time is far off unless the test runs its switch; today (Zagreb's day) with Okupljanje
// 00:00 and Početak 23:59 when the team's own Tu smo has to be open
const zagreb = (options: Intl.DateTimeFormatOptions, locale = "en-GB") => new Intl.DateTimeFormat(locale, {timeZone: "Europe/Zagreb", ...options}).format(new Date());
const zagrebToday = () => new Date(`${zagreb({}, "en-CA")}T00:00:00.000Z`);
// Početak 23:59 has passed in the day's last minutes: the tests that need it before them wait for tomorrow
const lastMinutes = zagreb({hour: "2-digit", minute: "2-digit", hourCycle: "h23"}) >= "23:58";
async function tournament(max_teams: number | null, {today = false} = {}) {
  const when = today ? {date: zagrebToday(), gathering_time: "00:00", start_time: "23:59"} : {date: day(7), gathering_time: "09:30", start_time: "10:00"};
  const t = await prisma.tournament.create({data: {tournament_name: `${tag} turnir`, rounds: 3, matches_per_round: 1, max_teams, ...when}});
  tournaments.push(t.tournament_id);
  return t.tournament_id;
}

const viewer = (id: number) => ({id, player_role: "PLAYER"});
const entryOf = (tournamentId: number, teamId: number) => prisma.tournamentTeam.findUnique({where: {tournament_id_team_id: {tournament_id: tournamentId, team_id: teamId}}});
const removedOf = (tournamentId: number) => prisma.tournamentRemovedEntry.findMany({where: {tournament_id: tournamentId}, orderBy: {team_id: "asc"}});
// the start time's switch, as the clock runs it a day after Početak
const switchNow = (tournamentId: number) => prisma.$transaction((tx) => closeArrival(tx, tournamentId, day(8)));

// p[0]+p[1] A, p[2]+p[3] B, p[4]+p[5] C, p[6]+p[7] D
const p: number[] = [];
const t: Record<string, number> = {};
let admin: {id: number; player_role: string};

before(async () => {
  for (let i = 0; i < 9; i++) p.push(await player(`p${i}`));
  admin = {id: p[8], player_role: "ADMIN"};
  t.A = await team("A", [p[0], p[1]]);
  t.B = await team("B", [p[2], p[3]]);
  t.C = await team("C", [p[4], p[5]]);
  t.D = await team("D", [p[6], p[7]]);
  // a Kolo of an odd number of teams has a Slobodna runda table, whose team is 0
  await prisma.team.upsert({where: {team_id: BYE_TEAM_ID}, update: {}, create: {team_id: BYE_TEAM_ID, team_name: `${tag} Bye`}});
});

after(async () => {
  const rounds = await prisma.tournamentRound.findMany({where: {tournament_id: {in: tournaments}}, select: {round_id: true}});
  const ids = rounds.map((r) => r.round_id);
  await prisma.ongoingMatch.deleteMany({where: {round_id: {in: ids}}});
  await prisma.match.deleteMany({where: {round_id: {in: ids}}});
  await prisma.tournamentRound.deleteMany({where: {tournament_id: {in: tournaments}}});
  await prisma.round.deleteMany({where: {id: {in: ids}}});
  await prisma.tournamentTeam.deleteMany({where: {tournament_id: {in: tournaments}}});
  // Obrisane prijave go with their tournament
  await prisma.tournament.deleteMany({where: {tournament_id: {in: tournaments}}});
  await prisma.teamPlayer.deleteMany({where: {team_id: {in: teams}}});
  await prisma.team.deleteMany({where: {team_id: {in: teams}}});
  await prisma.player.deleteMany({where: {id: {in: players}}});
  await prisma.$disconnect();
});

test("Obrisane prijave: the admin's bin and the team's own Odjavi keep the team there; Vrati prijavu and a new sign-up take it out", async () => {
  const id = await tournament(2);
  for (const teamId of [t.A, t.B]) assert.equal(await adminAddTeam(id, teamId), "REGISTERED");
  assert.equal(await adminAddTeam(id, t.C), "WAITING");

  // the admin's bin: A is gone from the entries, kept among Obrisane prijave as the admin's, and C comes in
  await signOff(id, t.A, admin, true);
  assert.equal(await entryOf(id, t.A), null);
  assert.equal((await entryOf(id, t.C))?.status, "REGISTERED");
  // the team's own Odjavi se: kept too, as the team's
  await signOff(id, t.B, viewer(p[2]));
  assert.deepEqual(
    (await removedOf(id)).map((r) => [r.team_id, r.by_admin]),
    [[t.A, true], [t.B, false]]
  );
  // Upravljanje turnirom shows them, the latest first, with their players
  const view = await getAdminTournament(id, admin);
  assert.deepEqual(
    view.removed.map((r) => [r.team_id, r.by_admin, r.players.length]),
    [[t.B, false, 2], [t.A, true, 2]]
  );

  // D fills the tournament; Vrati prijavu (Dodaj ekipu again) puts A on the waiting list and out of Obrisane prijave
  assert.equal(await adminAddTeam(id, t.D), "REGISTERED");
  assert.equal(await adminAddTeam(id, t.A), "WAITING");
  // B signs up again by itself: out of Obrisane prijave as well
  assert.equal((await signUp(id, viewer(p[2]), {team_id: t.B})).status, "WAITING");
  assert.deepEqual(await removedOf(id), []);

  // taken off again, by the team itself this time: the row says so
  await signOff(id, t.A, admin, true);
  await adminAddTeam(id, t.A);
  assert.deepEqual(await removedOf(id), []);
  await signOff(id, t.A, viewer(p[0]));
  assert.deepEqual((await removedOf(id)).map((r) => [r.team_id, r.by_admin]), [[t.A, false]]);
});

test("Otišli before the start time: no longer here and Otišla with the time, not Nije potvrdila; the switch leaves it out; Vrati ekipu brings it back", async () => {
  const id = await tournament(null);
  for (const teamId of [t.A, t.B, t.C]) await adminAddTeam(id, teamId);
  await adminSetArrival(id, t.A, true);
  await adminSetArrival(id, t.C, true);

  await adminSetArrival(id, t.A, false);
  const a = await entryOf(id, t.A);
  assert.ok(a && a.arrived_at == null && a.left_at != null && a.active, "Otišla, still in");
  const view = await getAdminTournament(id, admin);
  assert.ok(view.entries.find((e) => e.team_id === t.A)?.left_at, "the table reads Otišla");
  // B hasn't confirmed: one Nije potvrdilo, A isn't counted there
  assert.deepEqual([view.arrival_summary?.here, view.arrival_summary?.not_confirmed], [1, 1]);

  // Vrati ekipu: here again, no longer Otišla
  await adminSetArrival(id, t.A, true);
  const back = await entryOf(id, t.A);
  assert.ok(back?.arrived_at && back.arrived_by_admin && back.left_at == null);

  // left again before Početak: the switch makes it inactive, as a team that didn't come
  await adminSetArrival(id, t.A, false);
  await switchNow(id);
  assert.equal((await entryOf(id, t.A))?.active, false);
  assert.equal((await entryOf(id, t.C))?.active, true);
});

test("Otišli after the start time's switch, before Kolo 1: the team stops playing and a confirmed waiting team takes its place; back, it waits for a place", async () => {
  const id = await tournament(2);
  for (const teamId of [t.A, t.B]) await adminAddTeam(id, teamId);
  await adminAddTeam(id, t.C);
  for (const teamId of [t.A, t.B, t.C]) await adminSetArrival(id, teamId, true);
  await switchNow(id);
  assert.equal((await entryOf(id, t.C))?.status, "WAITING", "full: C waits, confirmed");

  await adminSetArrival(id, t.B, false);
  const b = await entryOf(id, t.B);
  assert.ok(b && !b.active && b.arrived_at == null && b.left_at != null);
  const c = await entryOf(id, t.C);
  assert.deepEqual([c?.status, c?.active], ["REGISTERED", true], "C takes B's place");

  // Vrati ekipu: the tournament is full again, so B waits (confirmed) for a place, no longer Otišla
  await adminSetArrival(id, t.B, true);
  const back = await entryOf(id, t.B);
  assert.ok(back && back.status === "WAITING" && back.arrived_at && back.left_at == null);
});

test("Otišli once Kolo 1 is out: excluded as Otišla (LEFT) after Kolo 1; Potvrdi dolazak is refused and Vrati ekipu (restoreTeam) brings it back", {skip: lastMinutes}, async () => {
  // on its day: a Kolo goes out only then (DECISIONS 175)
  const id = await tournament(null, {today: true});
  for (const teamId of [t.A, t.B, t.C, t.D]) {
    await adminAddTeam(id, teamId);
    await adminSetArrival(id, teamId, true);
  }
  await makeKoloDraft(id);
  await publishKolo(id, 1);

  await adminSetArrival(id, t.A, false);
  const a = await entryOf(id, t.A);
  assert.deepEqual([a?.excluded_reason, a?.excluded_kolo, a?.left_at], ["LEFT", 1, null]);
  assert.ok(a?.arrived_at, "its arrival stays");
  assert.equal((await getAdminTournament(id, admin)).entries.find((e) => e.team_id === t.A)?.excluded?.reason, "LEFT");
  // pressed twice: nothing more
  await adminSetArrival(id, t.A, false);
  assert.equal((await entryOf(id, t.A))?.excluded_kolo, 1);

  await assert.rejects(adminSetArrival(id, t.A, true), /Ekipa je isključena: prvo je vrati u turnir/);
  await restoreTeam(id, t.A);
  const back = await entryOf(id, t.A);
  assert.deepEqual([back?.excluded_at, back?.excluded_reason, back?.active, back?.status], [null, null, true, "REGISTERED"]);
});

test("the team's own Odlazimo after the start time shows Otišla with the time; the admin's Vrati ekipu brings it back", async () => {
  const id = await tournament(null);
  for (const teamId of [t.A, t.B]) {
    await adminAddTeam(id, teamId);
    await adminSetArrival(id, teamId, true);
  }
  await switchNow(id);

  await arrivalAction(id, viewer(p[0]), "leave");
  const a = await entryOf(id, t.A);
  assert.ok(a && !a.active && a.left_at != null);
  // its arrival stays, but it is no longer counted as Tu: only B is
  assert.ok(a.arrived_at);
  assert.equal((await getAdminTournament(id, admin)).arrival_summary?.here, 1);

  await adminSetArrival(id, t.A, true);
  const back = await entryOf(id, t.A);
  assert.ok(back && back.active && back.left_at == null);
});

// the window is today's 00:00 to 23:59, so not in its last minutes

test("the team's own Tu smo after the admin's Otišli: here again, no longer Otišla", {skip: lastMinutes}, async () => {
  const id = await tournament(null, {today: true});
  for (const teamId of [t.A, t.B]) await adminAddTeam(id, teamId);
  await adminSetArrival(id, t.A, true);
  await adminSetArrival(id, t.A, false);
  assert.ok((await entryOf(id, t.A))?.left_at);

  await arrivalAction(id, viewer(p[0]), "confirm");
  const a = await entryOf(id, t.A);
  assert.deepEqual([a?.arrived_at != null, a?.arrived_by, a?.arrived_by_admin, a?.left_at], [true, p[0], false, null]);
  assert.equal((await getAdminTournament(id, admin)).arrival_summary?.here, 1);
});
