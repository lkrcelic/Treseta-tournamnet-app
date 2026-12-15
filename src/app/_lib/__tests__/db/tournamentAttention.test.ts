import assert from "node:assert/strict";
import {after, test} from "node:test";
import {prisma} from "@/app/_lib/prisma";
import {attentionFor} from "@/app/_lib/service/tournament/attention";
import {syncTournament} from "@/app/_lib/service/tournament/clock";
import {answerAttendance} from "@/app/_lib/service/tournament/attendance";
import {leagueDate, leagueNight} from "@/app/_lib/dates";
import {NO_SHOW_ASK_MS, NO_SHOW_SKIP_MS, NO_SHOW_UNLOCK_MS} from "@/app/_lib/tournamentDay";

// The players' check on a tournament day (#127) against a real Postgres: which table is asked "Jesu li … za stolom?",
// when the app asks again (poll_in: 600 s on a day without a tournament, 30 s on one, 5 s while a question waits, or
// the seconds until the next question is due), the notice of a skipped table, and the clock that runs at most once in
// 4 seconds per tournament unless forced. The clock is frozen through the `now` parameter. Run with `npm run test:db`
// and DATABASE_URL on a throwaway database with the migrations applied. Never point it at production.

const tag = `ta${Date.now()}`;
const now = new Date();
const minutesAgo = (m: number) => new Date(now.getTime() - m * 60_000);
const tournaments: number[] = [];
const teams: number[] = [];
const players: number[] = [];

async function player(name: string) {
  const p = await prisma.player.create({
    data: {username: `${tag}${name}`.toLowerCase(), email: `${tag}${name}@example.com`, password_hash: "x", player_role: "PLAYER", first_name: name, last_name: tag},
  });
  players.push(p.id);
  return {id: p.id, player_role: "PLAYER"};
}

async function team(name: string, playerId: number) {
  const t = await prisma.team.create({data: {team_name: `${tag} ${name}`, teamPlayers: {create: {player_id: playerId}}}});
  teams.push(t.team_id);
  return t.team_id;
}

// a started tournament of today with one Kolo (so the clock never drafts another) and these teams in it
async function tournament(name: string, teamIds: number[], extra: {cancelled_at?: Date; started_at?: Date | null; date?: Date} = {}) {
  const t = await prisma.tournament.create({
    data: {
      tournament_name: `${tag} ${name}`,
      date: leagueNight(now),
      start_time: "18:00",
      rounds: 1,
      matches_per_round: 2,
      started_at: now,
      registrations_open: false,
      arrival_closed_at: now,
      organizer_phone: "0911234567",
      ...extra,
    },
  });
  tournaments.push(t.tournament_id);
  for (const id of teamIds) await prisma.tournamentTeam.create({data: {tournament_id: t.tournament_id, team_id: id, arrived_at: now}});
  return t.tournament_id;
}

async function table(tournamentId: number, team1: number, team2: number, publishedAt: Date, tableNumber = 1, roundDate = leagueNight(now)) {
  const r = await prisma.round.create({
    data: {
      team1_id: team1,
      team2_id: team2,
      round_number: 1,
      round_date: roundDate,
      table_number: tableNumber,
      status: "PUBLISHED",
      published_at: publishedAt,
      matches_per_round: 2,
      tournamentRounds: {create: {tournament_id: tournamentId}},
    },
  });
  return r.id;
}

// two teams of one player each at one table of their own tournament, the Kolo published `minutes` ago
async function scenario(name: string, minutes: number) {
  const viewer = await player(`${name}a`);
  const other = await player(`${name}b`);
  const mine = await team(`${name} A`, viewer.id);
  const theirs = await team(`${name} B`, other.id);
  const tournamentId = await tournament(name, [mine, theirs]);
  const roundId = await table(tournamentId, mine, theirs, minutesAgo(minutes), 3);
  return {viewer, tournamentId, roundId};
}

after(async () => {
  await prisma.signupBan.deleteMany({where: {OR: [{team_id: {in: teams}}, {player_id: {in: players}}, {tournament_id: {in: tournaments}}]}});
  await prisma.match.deleteMany({where: {round: {tournamentRounds: {some: {tournament_id: {in: tournaments}}}}}});
  await prisma.round.deleteMany({where: {tournamentRounds: {some: {tournament_id: {in: tournaments}}}}});
  await prisma.tournament.deleteMany({where: {tournament_id: {in: tournaments}}});
  await prisma.teamPlayer.deleteMany({where: {team_id: {in: teams}}});
  await prisma.team.deleteMany({where: {team_id: {in: teams}}});
  await prisma.player.deleteMany({where: {id: {in: players}}});
  await prisma.$disconnect();
});

test("a player in no team gets the quiet answer: no question, no notice, ask again in 10 minutes", async () => {
  const loner = await player("loner");
  assert.deepEqual(await attentionFor(loner, now), {now: now.toISOString(), prompt: null, notices: [], poll_in: 600});
});

test("a player whose only tournament today is cancelled gets the quiet answer, even with a table due", async () => {
  const viewer = await player("canca");
  const other = await player("cancb");
  const mine = await team("canc A", viewer.id);
  const theirs = await team("canc B", other.id);
  // a cancelled tournament never started
  const tournamentId = await tournament("cancelled", [mine, theirs], {cancelled_at: now, started_at: null});
  await table(tournamentId, mine, theirs, minutesAgo(5));
  assert.deepEqual(await attentionFor(viewer, now), {now: now.toISOString(), prompt: null, notices: [], poll_in: 600});
});

test("a player whose tournament is tomorrow gets the quiet answer, even with a table published", async () => {
  const viewer = await player("tmra");
  const other = await player("tmrb");
  const mine = await team("tmr A", viewer.id);
  const theirs = await team("tmr B", other.id);
  // the calendar day after today's: between 00:00 and 08:00 the league night's next day is today, a tournament day
  const tomorrow = new Date(leagueDate(now).getTime() + 24 * 60 * 60_000);
  const tournamentId = await tournament("tomorrow", [mine, theirs], {date: tomorrow});
  await table(tournamentId, mine, theirs, minutesAgo(5), 1, tomorrow);
  assert.deepEqual(await attentionFor(viewer, now), {now: now.toISOString(), prompt: null, notices: [], poll_in: 600});
});

test("1 minute after the Kolo: no question yet, and the question 3 minutes away doesn't beat the day's 30 s", async () => {
  const {viewer} = await scenario("one", 1);
  const a = await attentionFor(viewer, now);
  assert.equal(a.prompt, null);
  assert.deepEqual(a.notices, []);
  assert.equal(a.poll_in, 30);
});

test("a question due in a few seconds is asked again in 5 seconds, never sooner", async () => {
  const {viewer} = await scenario("soon", NO_SHOW_ASK_MS / 60_000 - 1 / 60);
  const a = await attentionFor(viewer, now);
  assert.equal(a.prompt, null);
  assert.equal(a.poll_in, 5);
});

test("a player at two waiting tables is asked again when the earlier question is due", async () => {
  const viewer = await player("twoa");
  const x = await player("twob");
  const y = await player("twoc");
  const mine1 = await team("two A1", viewer.id);
  const mine2 = await team("two A2", viewer.id);
  const theirs1 = await team("two X", x.id);
  const theirs2 = await team("two Y", y.id);
  const askIn = (s: number) => new Date(now.getTime() - NO_SHOW_ASK_MS + s * 1000);
  await table(await tournament("two first", [mine1, theirs1]), mine1, theirs1, askIn(20));
  await table(await tournament("two second", [mine2, theirs2]), mine2, theirs2, askIn(12));
  const a = await attentionFor(viewer, now);
  assert.equal(a.prompt, null);
  assert.equal(a.poll_in, 12);
});

test("5 minutes after the Kolo: the question about the viewer's table, ask again in 5 seconds", async () => {
  const {viewer, tournamentId, roundId} = await scenario("five", 5);
  const published = minutesAgo(5);
  const a = await attentionFor(viewer, now);
  assert.deepEqual(a.prompt, {
    round_id: roundId,
    tournament_id: tournamentId,
    tournament_name: `${tag} five`,
    kolo: 1,
    // a tournament of one Kolo: nothing to wait for after it (DECISIONS 174)
    kolo_name: "Kolo 1",
    next_kolo: null,
    table_number: 3,
    my_team: `${tag} five A`,
    opponent: `${tag} five B`,
    matches_per_round: 2,
    published_at: published.toISOString(),
    ask_at: new Date(published.getTime() + NO_SHOW_ASK_MS).toISOString(),
    unlock_at: new Date(published.getTime() + NO_SHOW_UNLOCK_MS).toISOString(),
    skip_at: new Date(published.getTime() + NO_SHOW_SKIP_MS).toISOString(),
    organizer_phone: "0911234567",
  });
  assert.deepEqual(a.notices, []);
  assert.equal(a.poll_in, 5);
});

test("two tables waiting for an answer: one question at a time, and the other comes once the first is answered", async () => {
  const viewer = await player("botha");
  const x = await player("bothb");
  const y = await player("bothc");
  const mine1 = await team("both A1", viewer.id);
  const mine2 = await team("both A2", viewer.id);
  const theirs1 = await team("both X", x.id);
  const theirs2 = await team("both Y", y.id);
  const r1 = await table(await tournament("both first", [mine1, theirs1]), mine1, theirs1, minutesAgo(5));
  const r2 = await table(await tournament("both second", [mine2, theirs2]), mine2, theirs2, minutesAgo(5));
  const first = await attentionFor(viewer, now);
  assert.ok(first.prompt && [r1, r2].includes(first.prompt.round_id));
  assert.equal(first.poll_in, 5);
  assert.equal(await answerAttendance(first.prompt.round_id, viewer, "PRESENT"), "PRESENT");
  const second = await attentionFor(viewer, now);
  assert.equal(second.prompt?.round_id, first.prompt.round_id === r1 ? r2 : r1);
  assert.equal(second.poll_in, 5);
});

test("11 minutes after the Kolo: the check skips the table, so no question but the skipped notice, and 30 s on a tournament day", async () => {
  const {viewer, tournamentId, roundId} = await scenario("eleven", 11);
  const a = await attentionFor(viewer, now);
  assert.equal(a.prompt, null);
  assert.deepEqual(a.notices, [
    {kind: "skipped", round_id: roundId, tournament_id: tournamentId, kolo: 1, kolo_name: "Kolo 1", table_number: 3, teams: [`${tag} eleven A`, `${tag} eleven B`], organizer_phone: "0911234567"},
  ]);
  assert.equal(a.poll_in, 30);
  const round = await prisma.round.findUniqueOrThrow({where: {id: roundId}});
  assert.deepEqual([round.open, round.attendance], [false, "SKIPPED"]);
});

test("a table answered Da, tu su asks nothing: 30 s on a tournament day", async () => {
  const {viewer, roundId} = await scenario("play", 5);
  assert.equal(await answerAttendance(roundId, viewer, "PRESENT"), "PRESENT");
  const a = await attentionFor(viewer, now);
  assert.deepEqual([a.prompt, a.notices, a.poll_in], [null, [], 30]);
});

test("the clock runs once in 4 seconds per tournament, unless forced", async () => {
  const {tournamentId, roundId} = await scenario("clock", 9);
  const first = minutesAgo(9);
  await syncTournament(tournamentId, {now});
  assert.equal((await prisma.round.findUniqueOrThrow({where: {id: roundId}})).attendance, null);

  // 2 minutes later the table is due, but the clock ran 2 s ago: nothing happens
  await prisma.round.update({where: {id: roundId}, data: {published_at: new Date(first.getTime() - 2 * 60_000)}});
  await syncTournament(tournamentId, {now: new Date(now.getTime() + 2_000)});
  assert.equal((await prisma.round.findUniqueOrThrow({where: {id: roundId}})).attendance, null);

  // 4 s after the last run it runs again and skips the table
  await syncTournament(tournamentId, {now: new Date(now.getTime() + 4_000)});
  assert.equal((await prisma.round.findUniqueOrThrow({where: {id: roundId}})).attendance, "SKIPPED");
});

test("a forced run ignores the 4-second gap", async () => {
  const {tournamentId, roundId} = await scenario("force", 9);
  await syncTournament(tournamentId, {now});
  await prisma.round.update({where: {id: roundId}, data: {published_at: minutesAgo(11)}});
  await syncTournament(tournamentId, {now});
  assert.equal((await prisma.round.findUniqueOrThrow({where: {id: roundId}})).attendance, null);
  await syncTournament(tournamentId, {now, force: true});
  assert.equal((await prisma.round.findUniqueOrThrow({where: {id: roundId}})).attendance, "SKIPPED");
});
