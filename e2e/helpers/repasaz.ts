// Švicarac + playoff's seeded tournaments (e2e/seed/scenarios/tournamentStages.ts). world.tournaments.staged: 12 teams,
// 4 Swiss Kolos, playoff 4 with a repasaž; Kolo 1 and 2 played, Kolo 3 waits as a draft, one dropped team paid. The
// tests change it through the admin's routes and put it back (restore), so every run starts from the seeded state.
// world.tournaments.playoff ("Kup u playoffu"): 8 teams, 2 Swiss Kolos, playoff 4 without a repasaž, its 1/2 finala with
// table 1 being played and table 2 over; the tests only read it.
import type {AdminTournament, TournamentStage} from "@/app/_interfaces/tournament";
import type {APIRequestContext} from "@playwright/test";
import {ONBOARDED, type Db} from "./db";
import {expect} from "./c3";

// Treseta: the admin's request context (Bela's c3 Admin), and a Kolo's tables as rows (Treseta's koloTables gives
// the teams of a test's own tournament)
type Admin = APIRequestContext;
export const koloTables = (db: Db, id: number, kolo: number) =>
  db.round.findMany({
    where: {tournamentRounds: {some: {tournament_id: id}}, round_number: kolo},
    orderBy: [{table_number: "asc"}, {id: "asc"}],
    include: {team1: {select: {team_name: true}}, team2: {select: {team_name: true}}},
  });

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

// Objavi for a Kolo waiting as a draft (Kolo 3 of the seeded tournament), through its route
export async function publishKolo(a: Admin, id: number, kolo: number) {
  await ok(await a.post(`${admin(id)}/kola/${kolo}/publish`), `Objavi Kolo ${kolo}`);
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

// The standings after the given Swiss Kolos straight from the tables, as the rules say: a win is a point, then the
// difference of the points of the games, then among teams level on both the same two counted on their tables with
// each other (međusobni omjer), then the name. The test's own count, not the app's.
export async function standingsAfter(db: Db, id: number, kolos: number): Promise<{teamId: number; name: string; points: number; diff: number}[]> {
  const tables = (
    await db.round.findMany({
      where: {tournamentRounds: {some: {tournament_id: id}}, round_number: {lte: kolos}, status: "PUBLISHED"},
      include: {matches: true, team1: {select: {team_name: true}}, team2: {select: {team_name: true}}},
    })
  ).filter((t) => t.team1_id !== 0 && t.team2_id !== 0);
  const count = (among: (t: (typeof tables)[number]) => boolean) => {
    const row = new Map<number, {teamId: number; name: string; points: number; diff: number}>();
    const of = (teamId: number, name: string) => row.get(teamId) ?? row.set(teamId, {teamId, name, points: 0, diff: 0}).get(teamId)!;
    for (const t of tables.filter(among)) {
      const d = t.matches.reduce((s, m) => s + (m.player_pair1_score ?? 0) - (m.player_pair2_score ?? 0), 0);
      const a = of(t.team1_id, t.team1.team_name);
      const b = of(t.team2_id, t.team2.team_name);
      a.points += t.team1_wins > t.team2_wins ? 1 : 0;
      b.points += t.team2_wins > t.team1_wins ? 1 : 0;
      a.diff += d;
      b.diff -= d;
    }
    return row;
  };
  const all = Array.from(count(() => true).values()).sort((x, y) => y.points - x.points || y.diff - x.diff);
  const out: typeof all = [];
  for (let i = 0; i < all.length; ) {
    let j = i + 1;
    while (j < all.length && all[j].points === all[i].points && all[j].diff === all[i].diff) j++;
    const group = all.slice(i, j);
    const ids = new Set(group.map((r) => r.teamId));
    const h2h = count((t) => ids.has(t.team1_id) && ids.has(t.team2_id));
    const m = (teamId: number) => h2h.get(teamId) ?? {points: 0, diff: 0};
    group.sort((x, y) => m(y.teamId).points - m(x.teamId).points || m(y.teamId).diff - m(x.teamId).diff || x.name.localeCompare(y.name, "hr"));
    out.push(...group);
    i = j;
  }
  return out;
}

// A team's player who opens Početna without an onboarding sheet (the seed gives every team of these tournaments one)
export async function phoneOf(db: Db, teamId: number): Promise<string> {
  const p = await db.player.findFirst({where: {...ONBOARDED, deleted_at: null, teamPlayers: {some: {team_id: teamId}}}, orderBy: {id: "asc"}, select: {username: true}});
  expect(p, `team ${teamId} has an onboarded player`).not.toBeNull();
  return p!.username;
}

// "1 pobjeda", "2 pobjede", "5 pobjeda"; a difference as the app writes it: +12, −77, 0
export const winsWord = (n: number) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? "pobjeda" : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? "pobjede" : "pobjeda"}`;
export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");
