// Trešeta blok's helpers (Bela's REDESIGN_PLAN.md package 5): players of the blok specs' own, teams they make for a test and take
// away after it, and Upis igre as a player taps it.
import {expect, type Browser, type Page} from "@playwright/test";
import type {Db} from "./db";
import {DESKTOP} from "./devices";
import {PASSWORD} from "./fixtures";
import type {App, World} from "./world";

// The blok specs' own players (scenarios/blok.ts: onboarded, in no team), so a Blok serija, a team or a saying of
// theirs never shows on another spec's screen; `from` keeps the specs that run at the same time on different players
export function blokPlayers(world: World["catalog"], from: number, n: number): {id: number; username: string; name: string}[] {
  const players = world.blok.slice(from, from + n);
  if (players.length < n) throw new Error(`the world has ${world.blok.length} blok players, not ${from + n}: start the app again (app.sh start) for a world with scenarios/blok.ts`);
  return players;
}

// a team of the given players for one test (Ekipe iz aplikacije needs two players a team); `drop` takes it away with
// its serije, partije and hands (onDelete: Cascade)
export async function blokTeam(db: Db, name: string, playerIds: number[]) {
  const team = await db.team.create({data: {team_name: name, founder_id1: playerIds[0], founder_id2: playerIds[1], teamPlayers: {create: playerIds.map((player_id) => ({player_id}))}}});
  return {id: team.team_id, name};
}

export async function dropTeams(db: Db, prefix: string) {
  await db.team.deleteMany({where: {team_name: {startsWith: prefix}}});
}

// Upis igre, Treseta's (Bela: who called, 162 and zvanja by their points): a side, its zvanja (3, 4) and its points
// typed (the other side gets the rest of 11); or Ručno with each side's own points ({Mi: "13", Vi: "2"}) and the
// answer to "s ovim dosta" when the hand reached the target (a side's name, or null for Ne, nitko nije zvao); Spremi
export type BlokHand = {side: string; points: string; zvanja?: (3 | 4)[]} | {custom: Record<string, string>; dosta?: string | null};

const sideBox = (page: Page, side: string) => page.getByRole("radio", {name: new RegExp(`^${side}: igra \\d+`)});

export async function enterHand(page: Page, h: BlokHand) {
  await expect(page.getByRole("heading", {name: /Upis igre/})).toBeAttached();
  const keys = page.getByRole("group", {name: "Bodovi igre"});
  const type = async (digits: string) => {
    for (const d of digits) await keys.getByRole("button", {name: d, exact: true}).click();
  };
  if ("custom" in h) {
    await keys.getByRole("button", {name: "Ručno"}).click();
    for (const [side, points] of Object.entries(h.custom)) {
      await sideBox(page, side).click();
      await type(points);
    }
  } else {
    await sideBox(page, h.side).click();
    for (const v of h.zvanja ?? []) await page.getByRole("button", {name: new RegExp(`^Zvanje ${v}(,|$)`)}).click();
    await type(h.points);
  }
  await page.getByRole("button", {name: "Spremi", exact: true}).click();
  if ("custom" in h && h.dosta !== undefined) {
    const sheet = page.getByRole("dialog", {name: "Je li netko zvao „s ovim dosta”?"});
    await sheet.getByRole("button", {name: h.dosta ?? "Ne, nitko nije zvao", exact: true}).click();
  }
}

// a hand's row on the scorepad, by its number ("Igra 2: 14 prema 0, ukupno 28 prema 7, …")
export const handRow = (page: Page, n: number) => page.getByRole("button", {name: new RegExp(`^Igra ${n}: `)});

// a computer's page logged in as `username`, for the admin's screens in a phone spec (Izreke is on the computer only)
export async function desktopPage(browser: Browser, app: App, username: string): Promise<Page> {
  const address = `10.251.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
  const context = await browser.newContext({...DESKTOP, baseURL: app.baseURL});
  await context.route(`${app.baseURL}/api/**`, (route) => route.continue({headers: {...route.request().headers(), "X-Forwarded-For": address}}));
  const res = await context.request.post("/api/login", {data: {username, password: PASSWORD}, headers: {"X-Forwarded-For": address}});
  expect(res.ok(), `login as ${username}: ${res.status()}`).toBeTruthy();
  return context.newPage();
}
