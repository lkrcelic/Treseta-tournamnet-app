// Natjecanja · Uživo (REDESIGN_PLAN.md package 3, DECISIONS 112) reads again every 30 s: a league night whose first Kolo
// is published while the tab is open comes into it, without a reload; and a night that has played its Broj kola leaves
// Uživo for Završeno before 08:00 (DECISIONS 115). The league is C1's E2E · Novo kolo, whose night the fixture empties
// before and after (helpers/c1.ts).
import type {Page} from "@playwright/test";
import {expect, pickTeams, test} from "../../helpers/c1";
import {publishTable, removeNight} from "../../helpers/scorepad";
import {playLeagueTable} from "../../helpers/leagueTable";
import type {LeagueNightRow} from "../../../src/app/_interfaces/league";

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

  const table = await publishTable(night.admin, db, night.league.id, night.night, [home.id, away.id]);
  const number = (await db.round.findUniqueOrThrow({where: {id: table.roundId}})).table_number;
  await page.clock.fastForward(30_000);
  // the player's team plays in it, the player's only league played tonight: Igraš at its table (Stol N)
  await expect(row).toHaveAccessibleName(new RegExp(`, Igraš, stol ${number}$`));
  await expect(row).toHaveAttribute("href", `/league/${night.league.id}/daily-standings`);
  await healthy(page);
});

test("Natjecanja · Uživo: večer lige koja odigra svoj Broj kola prelazi u Završeno s mjestom ekipe, bez čekanja 08:00", async ({as, db, night, healthy}) => {
  const {home, away, phone} = await pickTeams(db, night.league.id);
  // tonight's night plays one Kolo (set before its first Kolo, as Datumi does: a night with a Kolo keeps its Broj kola)
  const nightUrl = `/api/leagues/${night.league.id}/nights/${night.night}`;
  const nights = (await (await night.admin.get(`/api/leagues/${night.league.id}/nights`)).json()) as LeagueNightRow[];
  const own = nights.find((n) => n.date === night.night)!.rounds_per_night;
  const set = await night.admin.patch(nightUrl, {data: {rounds_per_night: 1}});
  expect(set.ok(), await set.text()).toBeTruthy();
  try {
    const table = await publishTable(night.admin, db, night.league.id, night.night, [home.id, away.id]);

    const page = await as(phone);
    await page.clock.install();
    const tabs = page.getByRole("tablist", {name: "Prikaz natjecanja"});
    const ours = page.getByRole("tabpanel").getByRole("link", {name: new RegExp(`^${escape(night.league.name)}, `)});
    // a played night opens its start screen (DECISIONS 176)
    const tonightHref = `/league/${night.league.id}/okupljanje/${night.night}`;
    // Završeno first, while the night is on: its places are read now, and tonight isn't among its rows (newest first)
    await page.goto("/natjecanja?prikaz=zavrseno");
    await expect(ours.first()).toBeVisible();
    await expect(ours.first()).not.toHaveAttribute("href", tonightHref);
    // Uživo has it (a tab is a change of the address: the fake clock runs the router's timers on)
    await tabs.getByRole("tab", {name: /^Uživo/}).click();
    await page.clock.runFor(2_000);
    await expect(tabs.getByRole("tab", {selected: true})).toHaveText(/Uživo$/);
    const number = (await db.round.findUniqueOrThrow({where: {id: table.roundId}})).table_number;
    await expect(ours).toHaveAccessibleName(new RegExp(`, Igraš, stol ${number}$`));

    // the table's two matches played to the end: the night has played its one Kolo; Uživo's next 30 s read, no reload
    await playLeagueTable(night.admin, db, table.roundId);
    await page.clock.fastForward(30_000);
    await expect(ours).toHaveCount(0);

    // Završeno has it first, tonight's, with the team's place as tonight's Dnevni poredak has it (read again now)
    await tabs.getByRole("tab", {name: "Završeno"}).click();
    await page.clock.runFor(2_000);
    await expect(tabs.getByRole("tab", {selected: true})).toHaveText("Završeno");
    await expect(ours.first()).toHaveAttribute("href", tonightHref);
    await expect(ours.first()).toHaveAccessibleName(new RegExp(`, Vaše mjesto: ${await placeTonight(page, night.league.id, night.night, home.id)}\\.$`));
    await healthy(page);
  } finally {
    // the night's Broj kola as it was, once its Kolo is gone (the fixture's clean-up then finds nothing)
    await removeNight(night.admin, night.league.id, night.night);
    const back = await night.admin.patch(nightUrl, {data: {rounds_per_night: own}});
    expect(back.ok(), await back.text()).toBeTruthy();
  }
});

// the team's place on tonight's Dnevni poredak, read as the player
async function placeTonight(page: Page, leagueId: number, date: string, team: number): Promise<number> {
  const res = await page.request.get(`/api/leagues/${leagueId}/daily-standings?date=${date}`);
  expect(res.status()).toBe(200);
  const rows = (await res.json()) as {team_id: number}[];
  const at = rows.findIndex((r) => Number(r.team_id) === team);
  expect(at, "the team is on tonight's table").toBeGreaterThanOrEqual(0);
  return at + 1;
}
