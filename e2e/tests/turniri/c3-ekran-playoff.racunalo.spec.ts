// C3 · Kolo preko cijelog ekrana for Švicarac + playoff (DECISIONS 171; canvas Format turnira FD7–FD9, note ft-d5), on
// the seeded tournaments (helpers/repasaz.ts):
// - "Kup s repasažem" with Kolo 3 published: the tables in two columns, Glavna's and Repasaž's (the team that paid
//   plays in Repasaž, alone, so with the bye), and the standings turning by themselves every 10 s, Glavna then Repasaž;
//   a pill takes the screen to its standings at once. The page's clock is a fake one, paused once the screen is open
//   and moved on by the test only.
// - "Kup u playoffu" in its 1/2 finala: the playoff's tree, the round being played with its live table and the one
//   over, the Finale and the match for 3rd place waiting with the team already through; back on Kolo 2 the Swiss
//   tables and the standings with the playoff's line, nothing turning (no repasaž).
// Expected values come from the database's tables (who paid, who sits where, who won table 2), not from the screen.
import type {Page} from "@playwright/test";
import {expect, test} from "../../helpers/c3";
import {koloTables, paidOf, publishKolo, restore, standingsAfter} from "../../helpers/repasaz";

const openScreen = async (page: Page, id: number, kolo: number) => {
  await page.goto(`/turniri/${id}/upravljanje?view=kola&kolo=${kolo}`);
  await page.getByRole("button", {name: "Preko cijelog ekrana"}).click();
  return page.getByRole("dialog");
};

test.describe("Kup s repasažem, Kolo 3 objavljeno", () => {
  let paid = new Map<number, number>();
  test.beforeEach(async ({db, world}) => {
    paid = await paidOf(db, world.tournaments.staged.id);
  });
  test.afterEach(async ({admin, db, world}) => {
    await restore(admin, db, world.tournaments.staged.id, paid);
  });

  test("stolovi u dva stupca, Glavna i Repasaž, a poredak se sam izmjenjuje svakih 10 s", async ({as, admin, db, world, healthy}) => {
    const id = world.tournaments.staged.id;
    await publishKolo(admin, id, 3);
    const [payer] = Array.from(paid.keys());
    const tables = await koloTables(db, id, 3);
    // the payer is Repasaž's only team: its table is the bye's; Glavna's 8 play the rest
    const repasaz = tables.filter((r) => r.team1_id === payer || r.team2_id === payer);
    const glavna = tables.filter((r) => !repasaz.includes(r));
    expect(repasaz).toHaveLength(1);
    expect(glavna).toHaveLength(4);
    const payerName = repasaz[0].team1_id === payer ? repasaz[0].team1.team_name : repasaz[0].team2.team_name;
    const order = await standingsAfter(db, id, 2);

    const page = await as("admin");
    await page.clock.install();
    const screen = await openScreen(page, id, 3);
    await expect(screen.getByRole("heading", {name: "Kolo 3", level: 2})).toBeVisible();
    // from here the page's time moves only when the test moves it
    await page.clock.pauseAt(Date.now() + 1_000);
    const glavnaColumn = screen.getByRole("region", {name: "Glavna"}).filter({has: page.getByRole("heading", {name: /^Glavna · /})});
    const repasazColumn = screen.getByRole("region", {name: "Repasaž"}).filter({has: page.getByRole("heading", {name: /^Repasaž · /})});
    await expect(glavnaColumn.getByRole("heading")).toHaveText("Glavna · 4 stola");
    await expect(repasazColumn.getByRole("heading")).toHaveText("Repasaž · 1 stol");
    await expect(repasazColumn).toContainText(payerName);
    for (const r of glavna) await expect(glavnaColumn).toContainText(r.team1.team_name);
    await expect(glavnaColumn).not.toContainText(payerName);

    // the standings: Glavna first, with its leader; 10 s later Repasaž, with the payer; 10 s later Glavna again
    const pills = screen.getByRole("tablist", {name: "Poredak na ekranu"}).getByRole("tab");
    await expect(pills).toHaveText([/^Glavna/, /^Repasaž/]);
    await expect(pills.first()).toHaveAttribute("aria-selected", "true");
    await expect(screen.getByRole("tabpanel", {name: "Glavna"})).toContainText(order[0].name);
    await page.clock.fastForward(10_000);
    await expect(pills.last()).toHaveAttribute("aria-selected", "true");
    await expect(screen.getByRole("tabpanel", {name: "Repasaž"})).toContainText(payerName);
    await page.clock.fastForward(10_000);
    await expect(pills.first()).toHaveAttribute("aria-selected", "true");
    // a pill: its standings at once
    await pills.last().click();
    await expect(screen.getByRole("tabpanel", {name: "Repasaž"})).toBeVisible();
    await healthy(page);
  });
});

test("Playoff preko cijelog ekrana je stablo: 1/2 finala uživo, Finale i za 3. mjesto čekaju s ekipom koja je prošla; Kolo 2 s crtom playoffa", async ({as, db, world, healthy}) => {
  const id = world.tournaments.playoff.id;
  const [t1, t2] = await koloTables(db, id, 3);
  expect([t1.open, t2.open]).toEqual([true, false]);
  const firstWon = t2.team1_wins > t2.team2_wins;
  const winner = firstWon ? t2.team1.team_name : t2.team2.team_name;
  const loser = firstWon ? t2.team2.team_name : t2.team1.team_name;

  const page = await as("admin");
  const screen = await openScreen(page, id, 3);
  await expect(screen.getByRole("heading", {name: "Playoff · 1/2 finala", level: 2})).toBeVisible();
  const tree = screen.getByRole("region", {name: "Playoff"});
  await expect(tree.getByRole("heading", {level: 3})).toHaveText(["1/2 finala", "Finale", "Za 3. mjesto"]);
  // the round being played: table 1 live with its games, table 2 over
  const semis = tree.getByRole("list", {name: "1/2 finala"});
  await expect(semis.getByRole("group", {name: `1/2 finala · stol 1: ${t1.team1.team_name} ${t1.team1_wins}, ${t1.team2.team_name} ${t1.team2_wins}, uživo`})).toBeVisible();
  await expect(semis.getByRole("group", {name: `1/2 finala · stol 2: ${t2.team1.team_name} ${t2.team1_wins}, ${t2.team2.team_name} ${t2.team2_wins}, završeno`})).toBeVisible();
  // the final: table 2's winner is through, table 1's still to come; the match for 3rd place the same with the losers
  await expect(tree.getByRole("list", {name: "Finale"}).getByRole("group", {name: `Finale · stol 1: Pobjednik stola 1, ${winner}`})).toBeVisible();
  await expect(tree.getByRole("group", {name: `Za 3. mjesto · stol 2: Poraženi 1/2 · stol 1, ${loser}`})).toBeVisible();

  // back on Kolo 2: the Swiss tables, and Poredak with the playoff's line under the 4th; nothing turns without a repasaž
  await screen.getByRole("button", {name: "Prethodno kolo"}).click();
  await expect(screen.getByRole("heading", {name: "Kolo 2", level: 2})).toBeVisible();
  await expect(screen.getByRole("region", {name: "Playoff"})).toHaveCount(0);
  await expect(screen.getByRole("tablist", {name: "Poredak na ekranu"})).toHaveCount(0);
  const order = await standingsAfter(db, id, 2);
  const standings = screen.getByRole("tabpanel", {name: "Poredak"});
  await expect(standings.getByRole("row", {name: /U playoff idu prvih 4/})).toBeVisible();
  await expect(standings).toContainText(order[0].name);
  await healthy(page);
});
