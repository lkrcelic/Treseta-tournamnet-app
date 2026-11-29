// Natjecanja · Uživo (REDESIGN_PLAN.md package 3, DECISIONS 112) reads again every 30 s: a league night whose first Kolo
// is published while the tab is open comes into it, without a reload. The league is C1's E2E · Novo kolo, whose night
// the fixture empties before and after (helpers/c1.ts).
import {expect, pickTeams, test} from "../../helpers/c1";
import {publishTable} from "../../helpers/scorepad";

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

test("Natjecanja · Uživo: kolo lige objavljeno dok je kartica otvorena dođe na sljedećem čitanju od 30 s", async ({as, db, night, healthy}) => {
  const {home, away, phone} = await pickTeams(db, night.league.id);
  const page = await as(phone);
  await page.clock.install();
  await page.goto("/natjecanja?prikaz=uzivo");
  const row = page.getByRole("tabpanel").getByRole("link", {name: new RegExp(`^${escape(night.league.name)}, `)});
  await expect(page.getByRole("tablist", {name: "Prikaz natjecanja"}).getByRole("tab", {selected: true})).toHaveText(/^Uživo/);
  // the first read is in (the live tournament of the seed is there), and the league's night isn't yet
  await expect(page.getByRole("tabpanel").getByRole("link").first()).toBeVisible();
  await expect(row).toHaveCount(0);

  await publishTable(night.admin, db, night.league.id, night.night, [home.id, away.id]);
  await page.clock.fastForward(30_000);
  // the player's team plays in it: Igraš, with its table when it is the player's only league played tonight
  await expect(row).toHaveAccessibleName(/, Igraš(, stol \d+)?$/);
  await expect(row).toHaveAttribute("href", `/league/${night.league.id}/daily-standings`);
  await healthy(page);
});
