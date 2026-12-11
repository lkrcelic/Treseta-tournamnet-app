import assert from "node:assert/strict";
import {after, before, beforeEach, mock, test} from "node:test";
import {Player} from "@prisma/client";
import {prisma} from "@/app/_lib/prisma";
import {NO_LIST_ERROR, OFF_LIST_ERROR, ONE_PLACE_ERROR, TOO_FEW_ERROR} from "@/app/_lib/nightList";
import {assertHereTonight, changeNightList, leagueArrivals, notHereTonight, setArrivals, teamArrivalAction} from "@/app/_lib/service/league/arrival";
import {nightSelection} from "@/app/_lib/service/league/nightList";
import {listLeagueNights, updateLeagueNight} from "@/app/_lib/service/league/nights";
import {removeTeamFromLeague} from "@/app/_lib/service/league/leagues";
import {mySchedule} from "@/app/_lib/service/league/schedule";
import {createPost, listOpenPosts} from "@/app/_lib/service/burza/burza";
import {banTeam} from "@/app/_lib/service/bans/bans";
import {InvalidResultError} from "@/app/_lib/validation/validateResult";

// Ekipe večeri (DECISIONS 147): a league night only the teams on its list play. Uredi večer saves the list (two teams at
// least, one place, kept when the night goes back to every team, moved with the night); a team off it doesn't see the
// night (mySchedule: Početna, Raspored, Natjecanja), can't say Tu smo nor be confirmed, isn't paired in Novo kolo and
// doesn't look for a substitute for it, while its players may sub for others; Novo kolo's Dodaj and Makni change it during
// the night, and a team taken off keeps its arrival, which counts again once it is back. The clock is 18:45 in Zagreb on
// 16.12. (the league starts at 19:00). Run with `npm run test:db` on a throwaway database.

const tag = `nl${Date.now()}`;
const TONIGHT = "2026-12-16";
const NEXT = "2026-12-23";
const LATER = "2026-12-30";
const night = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
let league = 0;
let open = 0;
let outsider = 0;
const places: number[] = [];
// Adut, Bura (on the list), Kvarta, Pagat (off it); Pagat gets a ban
const teams: number[] = [];
const names: string[] = [];
const players: Player[] = [];
const rounds: number[] = [];
let admin: Player;

const viewerOf = (p: Player) => ({id: p.id, player_role: "PLAYER" as const});
const nightsOf = async (p: Player) => (await mySchedule(viewerOf(p))).leagues.find((l) => l.league_id === league)?.nights ?? [];
const listRows = (iso: string) => prisma.leagueNightSelected.findMany({where: {league_id: league, night: night(iso)}, select: {team_id: true}, orderBy: {team_id: "asc"}});
const select = (iso: string, team_ids?: number[], selected_count: number | null = null) =>
  updateLeagueNight(league, iso, {selection: {selected_only: true, ...(team_ids && {team_ids, selected_count})}});
// a published table of the league that night
const table = async (iso: string, team1: number, team2: number) =>
  rounds.push(
    (
      await prisma.round.create({
        data: {team1_id: team1, team2_id: team2, round_date: night(iso), open: false, status: "PUBLISHED", published_at: new Date(), leagueRounds: {create: {league_id: league}}},
      })
    ).id
  );

before(async () => {
  admin = await prisma.player.create({data: {username: `${tag}a`, email: `${tag}a@example.com`, password_hash: "x", player_role: "ADMIN", first_name: "A", last_name: tag}});
  for (const p of ["adut", "adut2", "bura", "kvarta", "kvarta2"]) {
    players.push(await prisma.player.create({data: {username: `${tag}${p}`, email: `${tag}${p}@example.com`, password_hash: "x", player_role: "PLAYER", first_name: p, last_name: tag}}));
  }
  for (const name of ["Kartaš", "Lanterna"]) places.push((await prisma.location.create({data: {name: `${tag} ${name}`}})).location_id);
  league = (await prisma.league.create({data: {league_name: `${tag} liga`, rounds_per_night: 2, start_time: "19:00", location_id: places[0]}})).league_id;
  open = (await prisma.league.create({data: {league_name: `${tag} sve ekipe`, rounds_per_night: 2, start_time: "19:00"}})).league_id;
  await prisma.leagueNight.createMany({data: [TONIGHT, NEXT].map((iso) => ({league_id: league, night: night(iso)}))});
  await prisma.leagueNight.create({data: {league_id: open, night: night(TONIGHT)}});
  const members: Record<string, number[]> = {Adut: [players[0].id, players[1].id], Bura: [players[2].id], Kvarta: [players[3].id, players[4].id], Pagat: []};
  for (const name of ["Adut", "Bura", "Kvarta", "Pagat"]) {
    const team = await prisma.team.create({data: {team_name: `${tag} ${name}`, teamPlayers: {create: members[name].map((player_id) => ({player_id}))}}});
    teams.push(team.team_id);
    names.push(team.team_name);
    await prisma.leagueTeam.create({data: {league_id: league, team_id: team.team_id}});
  }
  await prisma.leagueTeam.create({data: {league_id: open, team_id: teams[0]}});
  outsider = (await prisma.team.create({data: {team_name: `${tag} Vani`}})).team_id;
  mock.timers.enable({apis: ["Date"], now: new Date("2026-12-16T17:45:00.000Z")});
});

beforeEach(async () => {
  await prisma.leagueArrival.deleteMany({where: {league_id: {in: [league, open]}}});
});

after(async () => {
  mock.timers.reset();
  await prisma.marketPost.deleteMany({where: {league_id: league}});
  await prisma.signupBan.deleteMany({where: {team_id: {in: teams}}});
  await prisma.leagueArrival.deleteMany({where: {league_id: {in: [league, open]}}});
  await prisma.round.deleteMany({where: {id: {in: rounds}}});
  await prisma.league.deleteMany({where: {league_id: {in: [league, open]}}});
  await prisma.teamPlayer.deleteMany({where: {team_id: {in: teams}}});
  await prisma.team.deleteMany({where: {team_id: {in: [...teams, outsider]}}});
  await prisma.location.deleteMany({where: {location_id: {in: places}}});
  await prisma.player.deleteMany({where: {id: {in: [admin.id, ...players.map((p) => p.id)]}}});
  await prisma.$disconnect();
});

test("Uredi večer saves Samo odabrane with its list, Datumi says how many play, and back to Sve ekipe lige keeps the list", async () => {
  const saved = await select(NEXT, [teams[0], teams[1], teams[0]], 2);
  assert.deepEqual([saved?.selected_only, saved?.selected, saved?.selected_count], [true, 2, 2]);
  const row = (await listLeagueNights(league))?.find((n) => n.date === NEXT);
  assert.deepEqual([row?.selected_only, row?.selected, row?.selected_count], [true, 2, 2]);
  // every team's again: the list stays for the next time
  const every = await updateLeagueNight(league, NEXT, {selection: {selected_only: false}});
  assert.deepEqual([every?.selected_only, every?.selected], [false, null]);
  assert.equal((await listRows(NEXT)).length, 2);
  // and comes back as it was
  const back = await updateLeagueNight(league, NEXT, {selection: {selected_only: true}});
  assert.deepEqual([back?.selected_only, back?.selected, back?.selected_count], [true, 2, 2]);
  // a night of every team's says nothing of a list
  const other = (await listLeagueNights(league))?.find((n) => n.date === TONIGHT);
  assert.deepEqual([other?.selected_only, other?.selected], [false, null]);
  // a new list over the stored one: Bura switched off, Kvarta on, picked by hand
  const changed = await select(NEXT, [teams[0], teams[2]]);
  assert.deepEqual([changed?.selected, changed?.selected_count], [2, null]);
  assert.deepEqual((await listRows(NEXT)).map((r) => r.team_id), [teams[0], teams[2]]);
  await select(NEXT, [teams[0], teams[1]], 2);
});

test("the list needs two teams of the league, and a night for selected teams is played at one place", async () => {
  await assert.rejects(select(NEXT, [teams[0]]), {message: TOO_FEW_ERROR});
  await assert.rejects(select(NEXT, [teams[0], outsider]), {message: "Sve ekipe moraju biti iz ove lige."});
  await assert.rejects(updateLeagueNight(league, NEXT, {second_location_id: places[1]}), {message: ONE_PLACE_ERROR});
  // nothing changed
  assert.deepEqual((await listRows(NEXT)).map((r) => r.team_id), [teams[0], teams[1]]);
  // a two-place night can't become one for selected teams either
  await updateLeagueNight(league, NEXT, {selection: {selected_only: false}});
  await updateLeagueNight(league, NEXT, {second_location_id: places[1]});
  await assert.rejects(select(NEXT), {message: ONE_PLACE_ERROR});
  await updateLeagueNight(league, NEXT, {second_location_id: null});
});

test("the database holds Odaberi prvih N's count between 2 and 500", async () => {
  const set = (selected_count: number) => prisma.leagueNight.update({where: {league_id_night: {league_id: league, night: night(NEXT)}}, data: {selected_count}});
  await assert.rejects(set(1), /LeagueNight_selected_count_check/);
  await assert.rejects(set(501), /LeagueNight_selected_count_check/);
  await set(500);
  await set(2);
});

test("a moved night takes its list along", async () => {
  await select(NEXT, [teams[0], teams[1]], 2);
  await updateLeagueNight(league, NEXT, {date: LATER});
  assert.deepEqual((await listRows(LATER)).map((r) => r.team_id), [teams[0], teams[1]]);
  assert.equal((await listLeagueNights(league))?.find((n) => n.date === LATER)?.selected, 2);
  await updateLeagueNight(league, LATER, {date: NEXT});
});

test("Tko igra ovu večer lists the league's teams in Ukupni poredak's order, without bans (Treseta's league has none), after the last night played", async () => {
  await banTeam(teams[3], {until: null, reason: "test"}, {id: admin.id, player_role: "ADMIN"});
  const before = await nightSelection(league, NEXT);
  // no night played yet
  assert.equal(before?.after, null);
  // Pagat leads, then Kvarta, Adut and Bura: not the order the teams were made in (nor the names')
  for (const [i, score] of [[3, 9], [2, 6], [0, 3], [1, 0]]) {
    await prisma.teamScore.create({data: {league_id: league, team_id: teams[i], score, rounds_played: 3}});
  }
  await table("2026-12-09", teams[0], teams[1]);
  const view = await nightSelection(league, NEXT);
  assert.equal(view?.selected_only, true);
  assert.deepEqual(view?.team_ids.sort(), [teams[0], teams[1]].sort());
  assert.deepEqual(view?.teams.map((t) => [t.team_id, t.rank]), [[teams[3], 1], [teams[2], 2], [teams[0], 3], [teams[1], 4]]);
  // Treseta: a team's sign-up ban is the tournaments', not the league's, so the list shows no ban (Bela: Pagat's)
  assert.equal(view?.teams.find((t) => t.team_id === teams[3])?.ban, null);
  assert.equal(view?.teams.find((t) => t.team_id === teams[0])?.ban, null);
  assert.equal(view?.after, "2026-12-09");
  assert.equal(await nightSelection(league, "2026-12-09"), null);
});

test("a team off tonight's list doesn't see the night (Početna, Raspored, Natjecanja); the list's teams do", async () => {
  assert.ok((await nightsOf(players[3])).includes(TONIGHT), "every team's night: Kvarta sees it");
  await select(TONIGHT, [teams[0], teams[1]], 2);
  assert.ok((await nightsOf(players[0])).includes(TONIGHT));
  assert.ok((await nightsOf(players[2])).includes(TONIGHT));
  assert.ok(!(await nightsOf(players[3])).includes(TONIGHT), "Kvarta is off the list");
  // next week's night (Adut and Bura only) neither
  assert.ok(!(await nightsOf(players[3])).includes(NEXT));
});

test("a team off the list can't say Tu smo nor be confirmed, and Novo kolo names it", async () => {
  await assert.rejects(teamArrivalAction(league, teams[2], viewerOf(players[3]), "confirm"), {message: OFF_LIST_ERROR});
  await assert.rejects(setArrivals(league, [teams[2]], true), (e: Error) => e instanceof InvalidResultError && e.message === `Ekipa ${names[2]} nije na popisu večeri. Prvo je dodaj na popis.`);
  // the list's team says Tu smo as on any night
  await teamArrivalAction(league, teams[0], viewerOf(players[0]), "confirm");
  await setArrivals(league, [teams[1]], true);
  await assertHereTonight(league, [teams[0], teams[1]]);
  await assert.rejects(assertHereTonight(league, [teams[0], teams[2]]), (e: Error) => e.message.includes(`${names[2]} nije na popisu večeri`));
  assert.deepEqual((await leagueArrivals(league)).list, {team_ids: [teams[0], teams[1]].sort((a, b) => a - b), top: 2});
});

test("Novo kolo's Makni and Dodaj: an arrival of a team taken off doesn't count, and counts again once it is back", async () => {
  await setArrivals(league, [teams[0], teams[1]], true);
  const off = await changeNightList(league, [teams[0]], false);
  assert.deepEqual(off.list?.team_ids, [teams[1]]);
  assert.equal(off.teams[teams[0]]?.here, true, "its arrival stays");
  assert.deepEqual(await notHereTonight(league, TONIGHT, [teams[0], teams[1]]), [teams[0]]);
  await assert.rejects(assertHereTonight(league, [teams[0], teams[1]]), (e: Error) => e.message.includes(`${names[0]} nije na popisu večeri`));
  const on = await changeNightList(league, [teams[0], teams[2]], true);
  assert.deepEqual(on.list?.team_ids.sort((a, b) => a - b), [teams[0], teams[1], teams[2]].sort((a, b) => a - b));
  assert.deepEqual(await notHereTonight(league, TONIGHT, [teams[0], teams[1], teams[2]]), [teams[2]]);
  assert.ok((await nightsOf(players[3])).includes(TONIGHT), "Kvarta sees the night once it is on the list");
  await changeNightList(league, [teams[2]], false);
  // only a night for selected teams has a list; only the league's teams go on it
  await assert.rejects(changeNightList(open, [teams[0]], true), {message: NO_LIST_ERROR});
  await assert.rejects(changeNightList(league, [outsider], true), {message: "Sve ekipe moraju biti iz ove lige."});
});

test("Burza: a team off the list doesn't look for a substitute for the night, and its player isn't busy that night", async () => {
  const ad = (teamId: number, mate: number) =>
    ({kind: "SUBSTITUTE", league_id: league, team_id: teamId, night: TONIGHT, with_player_id: mate, phone: "091 234 5678", note: "", save_phone: false}) as const;
  await assert.rejects(createPost(players[3], ad(teams[2], players[4].id)), {message: "Ekipa nije na popisu te večeri."});
  const post = await createPost(players[0], ad(teams[0], players[1].id));
  const shown = async (p: Player) => (await listOpenPosts(p)).find((x) => x.id === post.id);
  // Kvarta's player may sub tonight; Bura's plays
  assert.equal((await shown(players[3]))?.busy_team, null);
  assert.equal((await shown(players[2]))?.busy_team, names[1]);
});

test("a team taken off the list after it played a table that night still sees the night", async () => {
  // tonight's list is Adut and Bura; Kvarta is off it
  assert.ok(!(await nightsOf(players[3])).includes(TONIGHT));
  await table(TONIGHT, teams[0], teams[2]);
  assert.ok((await nightsOf(players[3])).includes(TONIGHT), "Kvarta played a table tonight");
});

test("a team taken out of the league drops off its night lists, so Datumi counts only the league's teams", async () => {
  await select(NEXT, [teams[0], teams[1], teams[3]], 3);
  assert.equal((await listLeagueNights(league))?.find((n) => n.date === NEXT)?.selected, 3);
  assert.equal(await removeTeamFromLeague(league, teams[3]), true);
  assert.equal((await listLeagueNights(league))?.find((n) => n.date === NEXT)?.selected, 2);
  assert.deepEqual((await listRows(NEXT)).map((r) => r.team_id), [teams[0], teams[1]]);
  assert.deepEqual((await nightSelection(league, NEXT))?.team_ids.sort(), [teams[0], teams[1]].sort());
});
