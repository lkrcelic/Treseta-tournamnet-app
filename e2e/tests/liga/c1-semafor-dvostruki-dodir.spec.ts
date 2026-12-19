// C1 · a double tap on the admin's phone scorepad step Nema zvanja on slow venue Wi-Fi counts one step, so
// Spremi goes back to that table's board, not past it to Dnevni poredak or out of the app (#131). The second tap lands
// while the router still waits for the next step, so the test slows the app's own page requests (RSC) down.
// Reduce motion is on: the steps' slide would otherwise take the second tap itself.
// The test publishes its own one-table Kolo in "E2E · Novo kolo"; the `night` fixture removes it afterwards. Treseta's
// hand starts on Zvanja (no trump caller, Bela's Tko je zvao and its Dalje), and a hand is 11 points.
import type {Locator, Page} from "@playwright/test";
import {expect, pickTeams, test} from "../../helpers/c1";
import {expectTotal, handRows, publishTable, startMatch} from "../../helpers/scorepad";

// two quick taps of a finger on the same spot, as a double tap on a phone
async function doubleTap(page: Page, button: Locator) {
  await expect(button).toBeVisible();
  const b = (await button.boundingBox())!;
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  // a finger's double tap: the second touch 120 ms after the first (two touches at once are one gesture to Chrome)
  await page.waitForTimeout(120);
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
}

test("the admin double-taps Nema zvanja on slow Wi-Fi, and Spremi takes them back to the same table's board with the new hand (Bela #131)", async ({as, db, night, healthy}) => {
  const {home, away} = await pickTeams(db, night.league.id);
  const table = await publishTable(night.admin, db, night.league.id, night.night, [home.id, away.id]);
  await startMatch(night.admin, table.roundId);

  const page = await as("admin");
  const boardPath = `/league/${night.league.id}/daily-standings/table/${table.roundId}`;
  // the admin comes from Dnevni poredak, as at the venue: a Spremi that goes back too far lands there
  await page.goto(`/league/${night.league.id}/daily-standings`);
  await page.goto(boardPath);
  await expect(page.getByRole("heading", {name: /^Tko (igra|je igrao) ovu rundu\?$/})).toBeVisible();
  await page.getByRole("button", {name: /^Potvrdi/}).click();
  const add = page.getByRole("button", {name: "Upiši igru", exact: true});
  await expect(add).toBeVisible();
  await expect(handRows(page)).toHaveCount(0);

  // no slide between the steps (the phone's Reduce motion), so the second tap reaches the page while the step loads
  await page.emulateMedia({reducedMotion: "reduce"});
  // venue Wi-Fi: every step's page request takes 1.5 s, so both taps of a double tap reach the same button
  await page.route("**/*", async (route) => {
    if (route.request().headers()["rsc"] === "1") await new Promise((r) => setTimeout(r, 1500));
    await route.continue();
  });

  await add.click();
  await expect(page.getByRole("radiogroup", {name: "Zvanja: upis za ekipu"})).toBeVisible();
  await doubleTap(page, page.getByRole("button", {name: "Nema zvanja", exact: true}));

  const keypad = page.getByRole("group", {name: "Bodovi igre"});
  await expect(keypad).toBeVisible();
  const box = page.getByRole("radiogroup", {name: "Igra: upis za ekipu"}).getByRole("radio", {name: new RegExp(`^${table.team1.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}: igra \\d+(,|$)`)});
  await box.click();
  await keypad.getByRole("button", {name: "7", exact: true}).click();
  await expect(box).toHaveAccessibleName(new RegExp(`^${table.team1.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}: igra 7(,|$)`));
  await page.getByRole("button", {name: "Spremi", exact: true}).click();

  // back on this table's board with the hand, not on Dnevni poredak or a blank page
  await expect(handRows(page)).toHaveCount(1);
  await expectTotal(page, table.team1.name, 7);
  await expectTotal(page, table.team2.name, 4);
  await expect(page).toHaveURL((url) => url.pathname === boardPath && !url.searchParams.has("korak"));
  await healthy(page);
});
