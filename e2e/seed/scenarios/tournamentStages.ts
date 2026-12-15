// Švicarac + playoff being played (DECISIONS 168/169): "Kup s repasažem", 12 teams, 4 Swiss Kolos, a playoff of 4
// (1/2 finala and Finale on 3 games, 3. mjesto on 1) and Repasaž at 10 €. Made through the app's services like the
// live tournament: Kolo 1 and Kolo 2 played to the last table, so the teams under the line after Kolo 2 are out of
// Glavna and Kolo 3 waits as a draft (with a repasaž the organizer publishes every Kolo). One of the dropped teams has
// paid for Repasaž and plays on in it; the other hasn't.
import type {Team} from "@prisma/client";
import {BYE_TEAM_ID} from "@/app/_lib/bye";
import {adminSetArrival, closeArrival} from "@/app/_lib/service/tournament/day";
import {makeKoloDraft, publishKolo, setRepechage} from "@/app/_lib/service/tournament/kola";
import {createTournament, getAdminTournament} from "@/app/_lib/service/tournament/tournaments";
import {type Ctx} from "../context";
import {playLiveTable} from "../live";
import {edgeOf, strengths} from "../play";
import type {People} from "./people";
import {enter, tournamentRequest, type TeamPool} from "./tournaments";

export const STAGED_NAME = "Kup s repasažem";

// night: the league night's date (YYYY-MM-DD); startedAt and gatheredAt its "HH:MM", as for the live tournament
export async function seedStagedTournament(ctx: Ctx, people: People, pool: TeamPool, teams: Team[], night: string, gatheredAt: string, startedAt: string) {
  const {prisma} = ctx;
  const rng = ctx.rng.fork("tournament-staged");
  const admin = people.admin.id;
  const id = await createTournament(
    tournamentRequest({
      name: STAGED_NAME,
      date: night,
      gathering_time: gatheredAt,
      start_time: startedAt,
      max_teams: 12,
      rounds: 4,
      matches_per_round: 1,
      // with a repasaž the organizer publishes the Kolos (AUTO_PUBLISH_REPECHAGE)
      auto_publish: false,
      format: "SWISS_PLAYOFF",
      playoff_size: 4,
      repechage: true,
      repechage_fee: 10,
      playoff_best_of: [3, 3],
      third_place_best_of: 1,
    }),
    admin,
  );
  await enter(ctx, pool, id, teams);
  for (const team of teams) await adminSetArrival(id, team.team_id, true);
  await prisma.$transaction((tx) => closeArrival(tx, id, ctx.now));

  const strength = strengths(rng, teams.map((t) => t.team_id));
  const tablesOf = (n: number) =>
    prisma.round.findMany({where: {tournamentRounds: {some: {tournament_id: id}}, round_number: n}, orderBy: {table_number: "asc"}});
  const playKolo = async (n: number, minutesAgo: number) => {
    // the draft is there when the Kolo before closed (afterTableClosed), Kolo 1's is made here
    if ((await tablesOf(n)).length === 0) await makeKoloDraft(id);
    await publishKolo(id, n);
    for (const r of (await tablesOf(n)).filter((r) => r.team2_id !== BYE_TEAM_ID && r.team1_id !== BYE_TEAM_ID)) {
      await playLiveTable(
        ctx,
        rng,
        {roundId: r.id, team1: r.team1_id, team2: r.team2_id, matchesPerRound: 1, declarations: true, edge: edgeOf(strength, r.team1_id, r.team2_id)},
        people.activeRosters,
        {finished: 1},
      );
    }
    await prisma.round.updateMany({
      where: {tournamentRounds: {some: {tournament_id: id}}, round_number: n},
      data: {published_at: new Date(ctx.now.getTime() - minutesAgo * 60_000)},
    });
  };
  await playKolo(1, 110);
  await playKolo(2, 55);

  // out of Glavna after Kolo 2 (Prijave's Ispali bez repasaža, in standings order): the first pays
  const viewer = {id: admin, player_role: people.admin.player_role};
  const before = (await getAdminTournament(id, viewer)).results.stage;
  const out = before?.unpaid ?? [];
  if (out.length < 2 || out.some((x) => x.after !== 2)) throw new Error(`${STAGED_NAME}: expected teams out of Glavna after Kolo 2, got ${JSON.stringify(out)}`);
  await setRepechage(id, out[0].team_id, true, admin);
  const draft = await tablesOf(3);
  if (draft.length === 0 || draft.some((r) => r.status !== "DRAFT")) throw new Error(`${STAGED_NAME}: Kolo 3 should wait as a draft`);

  ctx.catalog.tournaments.staged = {
    id,
    name: STAGED_NAME,
    state: `Švicarac + playoff 4 s repasažem, 12 ekipa: Kolo 1 i 2 odigrani, Kolo 3 čeka kao skica; ispali nakon Kola 2: ${out
      .map((e, i) => `${e.team_name}${i === 0 ? " (repasaž plaćen)" : ""}`)
      .join(", ")}`,
  };
}
