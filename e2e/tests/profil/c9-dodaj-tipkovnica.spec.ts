// #137 · The admin's "Dodaj …" search fields on the phone Ekipa and Igrač pages sit low on the page: with the keyboard
// open, the hits (each with its Dodaj) opened under the keyboard. The field now moves up when the keyboard opens, so
// the field and its first hits stay above it. The test only types, it adds nothing.
import type {Page} from "@playwright/test";
import {expect, test} from "../../helpers/fixtures";

// the keyboard as Android opens it: the screen itself gets shorter (headless Chromium can't shrink only the visual
// viewport, as iOS does)
const KEYBOARD_HEIGHT = 460;

async function typeWithKeyboard(page: Page, placeholder: string, text: string) {
  const full = page.viewportSize()!;
  const field = page.getByLabel(placeholder, {exact: true});
  await field.click();
  await expect(field).toBeFocused();
  await page.setViewportSize({width: full.width, height: KEYBOARD_HEIGHT});
  await field.pressSequentially(text);
  const hits = page.getByRole("list", {name: "Rezultati"}).getByRole("listitem");
  await expect(hits.first()).toBeAttached();
  await expect(field, placeholder).toBeInViewport({ratio: 1});
  await expect(hits.first(), `${placeholder}: the first hit`).toBeInViewport({ratio: 1});
  await expect(hits.first().getByRole("button", {name: /^Dodaj: /})).toBeInViewport({ratio: 1});
  await page.setViewportSize(full);
}

test("Ekipa (admin, mobitel): s otvorenom tipkovnicom Dodaj igrača i Dodaj u ligu pokazuju prve rezultate iznad tipkovnice (#137)", async ({as, db, healthy}) => {
  const team = await db.team.findFirstOrThrow({where: {teamPlayers: {some: {}}}, orderBy: {team_id: "asc"}, select: {team_id: true}});
  const page = await as("admin");
  await page.goto(`/teams/${team.team_id}`);
  await expect(page.getByLabel("Dodaj igrača · ime ili korisničko ime", {exact: true})).toBeVisible();
  await typeWithKeyboard(page, "Dodaj igrača · ime ili korisničko ime", "a");
  await page.keyboard.press("Escape");
  await typeWithKeyboard(page, "Dodaj u ligu · ime lige", "a");
  await healthy(page);
});

test("Igrač (admin, mobitel): s otvorenom tipkovnicom Dodaj u ekipu pokazuje prve rezultate iznad tipkovnice (#137)", async ({as, db, healthy}) => {
  const player = await db.player.findFirstOrThrow({where: {active: true, player_role: "PLAYER", teamPlayers: {some: {}}}, orderBy: {id: "asc"}, select: {id: true}});
  const page = await as("admin");
  await page.goto(`/players/${player.id}`);
  await expect(page.getByLabel("Dodaj u ekipu · ime ekipe", {exact: true})).toBeVisible();
  await typeWithKeyboard(page, "Dodaj u ekipu · ime ekipe", "a");
  await healthy(page);
});
