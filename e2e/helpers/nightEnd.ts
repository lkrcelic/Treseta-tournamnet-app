import {expect, type Page} from "@playwright/test";

// What a past league night's row in Natjecanja · Završeno (and Karta's place card) ends with for the team: its place
// as that night's Dnevni poredak lists it (read as the page's viewer), or Rezultati when it didn't play a Kolo of it
export async function nightEnd(page: Page, leagueId: number, date: string, team: number): Promise<RegExp> {
  const res = await page.request.get(`/api/leagues/${leagueId}/daily-standings?date=${date}`);
  expect(res.status()).toBe(200);
  const rows = (await res.json()) as {team_id: number; rounds_played: unknown}[];
  const at = rows.findIndex((r) => Number(r.team_id) === team);
  return at >= 0 && Number(rows[at].rounds_played) > 0 ? new RegExp(`, Vaše mjesto: ${at + 1}\\.$`) : /, Rezultati$/;
}
