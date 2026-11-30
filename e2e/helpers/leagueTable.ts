import {expect, type APIRequestContext} from "@playwright/test";
import type {Db} from "./db";
import {addHands, startMatch, type ApiHand} from "./scorepad";

// A league table played through to its end as the scorepad saves it: two matches of four 11 : 0 hands for team 1
// (Treseta's game: 44 : 0, past 41; Bela's plays seven 152 : 10 hands to 1001), Završi meč after each; the first opens
// the second, the second closes the table
export async function playLeagueTable(admin: APIRequestContext, db: Db, roundId: number) {
  const hands: ApiHand[] = Array.from({length: 4}, () => ({points: [11, 0] as [number, number]}));
  const first = await startMatch(admin, roundId);
  await addHands(admin, first, hands);
  const done = await admin.post("/api/matches", {data: first});
  expect(done.ok(), `Završi meč 1: ${await done.text()}`).toBeTruthy();
  const second = (await db.ongoingMatch.findFirstOrThrow({where: {round_id: roundId}})).id;
  await addHands(admin, second, hands);
  const end = await admin.post("/api/matches", {data: second});
  expect(end.ok(), `Završi meč 2: ${await end.text()}`).toBeTruthy();
  expect((await db.round.findUniqueOrThrow({where: {id: roundId}})).open, "the table is closed").toBe(false);
}

// Tonight's Broj kola of a league night set through Datumi (before its first Kolo: a night with a Kolo keeps its
// Broj kola); restore() puts the night's own back, once its Kolos are gone
export async function setNightRounds(admin: APIRequestContext, leagueId: number, night: string, rounds: number): Promise<{restore: () => Promise<void>}> {
  const url = `/api/leagues/${leagueId}/nights/${night}`;
  const nights = (await (await admin.get(`/api/leagues/${leagueId}/nights`)).json()) as {date: string; rounds_per_night: number | null}[];
  const own = nights.find((n) => n.date === night)!.rounds_per_night;
  const set = await admin.patch(url, {data: {rounds_per_night: rounds}});
  expect(set.ok(), await set.text()).toBeTruthy();
  return {
    restore: async () => {
      const back = await admin.patch(url, {data: {rounds_per_night: own}});
      expect(back.ok(), await back.text()).toBeTruthy();
    },
  };
}
