// Početna and a league night (REDESIGN_PLAN.md package 2, DECISIONS 109–110): while the player's league plays tonight,
// Početna reads the evening and the player's table again every 30 s, so the Kolo the admin publishes meanwhile turns
// it to status 3 with the team's table on top (Započni igru) and the night's Poredak i kola under it, without a reload.
// The league is C1's E2E · Novo kolo, whose night the fixture empties before and after (helpers/c1.ts).
import {escape} from "../../helpers/c3";
import {expect, pickTeams, test} from "../../helpers/c1";
import {publishTable} from "../../helpers/scorepad";

test("a Kolo published while Početna is open shows the team's table on its next 30 s read, with Poredak i kola under it", async ({as, db, night, healthy}) => {
  const {home, away, phone} = await pickTeams(db, night.league.id);
  const page = await as(phone);
  await page.clock.install();
  await page.goto("/");
  const start = page.getByRole("button", {name: new RegExp(`^STOL \\d+ .*${escape(home.name)}.*Započni igru$`)});
  // status 2 first, read without a table: tonight's card of the night that has no Kolo yet
  await expect(page.getByRole("region", {name: "Večeras"})).toBeVisible();
  await expect(start).toHaveCount(0);

  const table = await publishTable(night.admin, db, night.league.id, night.night, [home.id, away.id]);
  await page.clock.fastForward(30_000);
  await expect(start).toBeVisible();
  const pills = page.getByRole("region", {name: "Liga"}).getByRole("tablist", {name: "Poredak i kola"});
  await expect(pills.getByRole("tab", {selected: true})).toHaveText(`Kolo ${table.roundNumber}`);
  await healthy(page);
});
