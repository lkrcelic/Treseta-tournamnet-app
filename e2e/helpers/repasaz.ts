// Švicarac + playoff's seeded tournament (world.tournaments.staged, e2e/seed/scenarios/tournamentStages.ts): 12 teams,
// 4 Swiss Kolos, playoff 4 with a repasaž; Kolo 1 and 2 played, Kolo 3 waits as a draft, one dropped team paid. The
// tests change it through the admin's routes and put it back (restore), so every run starts from the seeded state.
import type {AdminTournament, TournamentStage} from "@/app/_interfaces/tournament";
import type {APIRequestContext} from "@playwright/test";
import type {Db} from "./db";
import {expect} from "./c3";

// Treseta: the admin's request context (Bela's c3 Admin), and a Kolo's tables as rows (Treseta's koloTables gives
// the teams of a test's own tournament)
type Admin = APIRequestContext;
export const koloTables = (db: Db, id: number, kolo: number) =>
  db.round.findMany({where: {tournamentRounds: {some: {tournament_id: id}}, round_number: kolo}, orderBy: [{table_number: "asc"}, {id: "asc"}]});

const admin = (id: number) => `/api/admin/tournaments/${id}`;

async function ok(res: Awaited<ReturnType<Admin["get"]>>, what: string) {
  expect(res.ok(), `${what}: ${res.status()} ${await res.text()}`).toBeTruthy();
  return res;
}

// The stage as Upravljanje turnirom reads it
export async function stageOf(a: Admin, id: number): Promise<TournamentStage> {
  const t = (await (await ok(await a.get(admin(id)), "Upravljanje turnirom")).json()) as AdminTournament;
  expect(t.results.stage, "a Švicarac + playoff tournament has its stage").not.toBeNull();
  return t.results.stage!;
}

// Prijave's Repasaž switch through its route
export async function setRepechage(a: Admin, id: number, teamId: number, on: boolean) {
  await ok(await a.patch(`${admin(id)}/teams/${teamId}`, {data: {repechage: on}}), `Repasaž ${on ? "uključen" : "isključen"} ekipi ${teamId}`);
}

// The teams a Kolo's tables seat (not the bye, team 0)
export async function seatedIn(db: Db, id: number, kolo: number): Promise<number[]> {
  return (await koloTables(db, id, kolo)).flatMap((r) => [r.team1_id, r.team2_id]).filter((x) => x !== 0).sort((x, y) => x - y);
}

// What the seed left: the teams that paid for Repasaž (their repechage_from)
export async function paidOf(db: Db, id: number): Promise<Map<number, number>> {
  const rows = await db.tournamentTeam.findMany({where: {tournament_id: id, repechage_from: {not: null}}, select: {team_id: true, repechage_from: true}});
  return new Map(rows.map((r) => [r.team_id, r.repechage_from!]));
}

// Back to the seeded state: Kolo 3 unpublished as a draft, the repasaž of the seeded payers only
export async function restore(a: Admin, db: Db, id: number, paid: Map<number, number>) {
  const k3 = await koloTables(db, id, 3);
  if (k3.some((r) => r.status === "PUBLISHED")) {
    const played = k3.some((r) => !r.open && r.team1_id !== 0 && r.team2_id !== 0);
    await ok(await a.delete(`${admin(id)}/kola/3${played ? "?rezultati=1" : ""}`), "Obriši Kolo 3");
  }
  for (const [teamId, on] of await currentPaid(db, id)) if (!paid.has(teamId) && on) await setRepechage(a, id, teamId, false);
  for (const teamId of Array.from(paid.keys())) if (!(await currentPaid(db, id)).has(teamId)) await setRepechage(a, id, teamId, true);
  if ((await koloTables(db, id, 3)).length === 0) await ok(await a.post(`${admin(id)}/kola`, {data: {}}), "Složi Kolo 3");
  expect(await paidOf(db, id)).toEqual(paid);
  expect((await koloTables(db, id, 3)).every((r) => r.status === "DRAFT")).toBeTruthy();
}

async function currentPaid(db: Db, id: number) {
  return new Map(Array.from(await paidOf(db, id)).map(([teamId]) => [teamId, true]));
}

// The standings after the given Swiss Kolos straight from the tables, as the rules say (a win is a point, then the
// difference of the points of the games): the test's own count, not the app's
export async function standingsAfter(db: Db, id: number, kolos: number): Promise<{teamId: number; name: string; points: number; diff: number}[]> {
  const tables = await db.round.findMany({
    where: {tournamentRounds: {some: {tournament_id: id}}, round_number: {lte: kolos}, status: "PUBLISHED"},
    include: {matches: true, team1: {select: {team_name: true}}, team2: {select: {team_name: true}}},
  });
  const row = new Map<number, {teamId: number; name: string; points: number; diff: number}>();
  const of = (teamId: number, name: string) => row.get(teamId) ?? row.set(teamId, {teamId, name, points: 0, diff: 0}).get(teamId)!;
  for (const t of tables) {
    if (t.team1_id === 0 || t.team2_id === 0) continue;
    const d = t.matches.reduce((s, m) => s + (m.player_pair1_score ?? 0) - (m.player_pair2_score ?? 0), 0);
    const a = of(t.team1_id, t.team1.team_name);
    const b = of(t.team2_id, t.team2.team_name);
    a.points += t.team1_wins > t.team2_wins ? 1 : 0;
    b.points += t.team2_wins > t.team1_wins ? 1 : 0;
    a.diff += d;
    b.diff -= d;
  }
  return Array.from(row.values()).sort((x, y) => y.points - x.points || y.diff - x.diff);
}
