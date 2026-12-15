// C3 · Švicarac + playoff on the players' phones (DECISIONS 170; canvas Format turnira FP1–FP5; FORMAT_TURNIRA_FAZA2_PLAN.md
// §7 and §11 B), on the seeded tournaments (helpers/repasaz.ts):
// - "Kup s repasažem" after Kolo 2: Kolo 3 waits as a draft, 4 teams are out of Glavna and one of them has paid. A player
//   in Glavna sees the red line and not the teams out without a repasaž (B3); a player out of Glavna gets the card
//   Ispali iz Glavne with the price, no Odlazimo, Repasaž open (B2), and once the organizer takes the money plays Kolo 3
//   in Repasaž.
// - "Kup u playoffu" in its 1/2 finala: table 1 being played (a game won, the second under way), table 2 over. The
//   players of table 1 see the round's name and games and Nastavi igru, no Odlazimo (B1), the round's tables counting
//   games; table 2's winner waits for the Finale, its loser for the match for 3rd place, and a team out of the playoff has
//   Kraj turnira. Poredak i rezultati names the Kolos and draws the playoff's line under the 4th.
// Expected values come from the tests' own count of the tables (standingsAfter), not from the app's standings.
import type {Page} from "@playwright/test";
import {escape, expect, test} from "../../helpers/c3";
import {koloTables, paidOf, phoneOf, restore, setRepechage, signed, standingsAfter, winsWord} from "../../helpers/repasaz";

// a standings list's lines in order: a team's row by its text, a line by its label ("| Ispali nakon Kola 2 · 4 ekipe")
const linesOf = (page: Page, list: string) =>
  page
    .getByRole("list", {name: list, exact: true})
    .locator(":scope > li")
    .evaluateAll((els) => els.map((e) => (e.getAttribute("role") === "separator" ? `| ${e.getAttribute("aria-label")}` : (e.textContent ?? ""))));

const tabs = (page: Page) => page.getByRole("tablist", {name: "Poredak i kola"}).getByRole("tab");

test.describe("Kup s repasažem nakon Kola 2", () => {
  let paid = new Map<number, number>();

  test.beforeEach(async ({db, world}) => {
    paid = await paidOf(db, world.tournaments.staged.id);
    expect(paid.size, "the seed has one team that paid for Repasaž").toBe(1);
  });

  test.afterEach(async ({admin, db, world}) => {
    await restore(admin, db, world.tournaments.staged.id, paid);
  });

  test("Igrač u Glavnoj vidi crtu ispadanja, platišu ispod nje, a ispale bez repasaža nigdje (B3); bez platiše crta zatvara popis", async ({as, admin, db, world, healthy}) => {
    const id = world.tournaments.staged.id;
    const order = await standingsAfter(db, id, 2);
    expect(order).toHaveLength(12);
    // with a repasaž 4 drop after Kolo 2 (12 → 8 → 4 → 1): the last 4 of the standings, one of them paid
    const out = order.slice(8);
    const [payer] = Array.from(paid.keys());
    expect(out.map((r) => r.teamId)).toContain(payer);
    const unpaid = out.filter((r) => r.teamId !== payer);

    const page = await as(await phoneOf(db, order[0].teamId));
    await page.goto("/");
    // between the Kolos: the next one with the standings the team is in
    const card = page.getByRole("link", {name: "Kup s repasažem: Kolo 3 uskoro"});
    await expect(card).toContainText("Kolo 3/4 · Glavna");
    await expect(tabs(page)).toHaveText(["Glavna", "Repasaž", "Kolo 1", "Kolo 2"]);
    await expect(tabs(page).first()).toHaveAttribute("aria-selected", "true");
    // Glavna of Kolo 2: the 8 above the line, the red line, the team that paid (it was in Glavna for Kolo 2); the 3 that
    // didn't pay aren't shown, the line still counts all 4
    await expect
      .poll(() => linesOf(page, "Glavna"))
      .toEqual([...order.slice(0, 8).map((r) => expect.stringContaining(r.name)), "| Ispali nakon Kola 2 · 4 ekipe", expect.stringContaining(out.find((r) => r.teamId === payer)!.name)]);
    for (const r of unpaid) await expect(page.getByRole("list", {name: "Glavna", exact: true})).not.toContainText(r.name);
    // Repasaž: the payer alone
    await tabs(page).filter({hasText: "Repasaž"}).click();
    await expect(page.getByRole("list", {name: "Repasaž", exact: true}).getByRole("listitem")).toHaveText([new RegExp(escape(out.find((r) => r.teamId === payer)!.name))]);
    await healthy(page);

    // Poredak i rezultati, for anyone: the same Glavna
    const guest = await as("guest");
    await guest.goto(`/turniri/${id}/poredak`);
    await expect(guest.getByRole("heading", {name: "Glavna", level: 1})).toBeVisible();
    await expect(guest.getByRole("tablist", {name: "Prikaz"}).getByRole("tab")).toHaveText(["Glavna", "Repasaž", "Kolo 1", "Kolo 2"]);
    await expect(guest.getByRole("separator", {name: "Ispali nakon Kola 2 · 4 ekipe"})).toBeVisible();
    const table = guest.getByRole("tabpanel", {name: "Glavna"});
    for (const r of unpaid) await expect(table).not.toContainText(r.name);
    await expect(table).toContainText(order[7].name);
    // Repasaž's pill stays in the address: the guest opens on Glavna, the reload keeps Repasaž
    await guest.getByRole("tablist", {name: "Prikaz"}).getByRole("tab", {name: "Repasaž"}).click();
    await expect(guest).toHaveURL(new RegExp(`/turniri/${id}/poredak\\?repasaz=1$`));
    await guest.reload();
    await expect(guest.getByRole("heading", {name: "Repasaž", level: 1})).toBeVisible();
    await healthy(guest);

    // the payer switched off again (the organizer took it back before Kolo 3): nobody under the line is shown, and the
    // red line closes Glavna, still counting all 4 (DECISIONS 170)
    await setRepechage(admin, id, payer, false);
    await page.reload();
    await expect
      .poll(() => linesOf(page, "Glavna"))
      .toEqual([...order.slice(0, 8).map((r) => expect.stringContaining(r.name)), "| Ispali nakon Kola 2 · 4 ekipe"]);
    await healthy(page);
    // and on Poredak i rezultati, under its last row
    await guest.goto(`/turniri/${id}/poredak`);
    await expect(guest.getByRole("heading", {name: "Glavna", level: 1})).toBeVisible();
    await expect(guest.getByRole("separator", {name: "Ispali nakon Kola 2 · 4 ekipe"})).toBeVisible();
    await expect(guest.getByRole("tabpanel", {name: "Glavna"})).not.toContainText(order.find((r) => r.teamId === payer)!.name);
    await healthy(guest);
  });

  test("Ispala ekipa vidi Ispali iz Glavne s cijenom i bez Odlazimo; kad organizator naplati, igra Kolo 3 u Repasažu", async ({as, admin, db, world, healthy}) => {
    const id = world.tournaments.staged.id;
    const order = await standingsAfter(db, id, 2);
    const [payer] = Array.from(paid.keys());
    // the last of the teams out that didn't pay: its place counts every team, also the ones players don't see
    const place = order.map((r, i) => ({r, i})).filter(({r, i}) => i >= 8 && r.teamId !== payer).slice(-1)[0].i;
    // a team out that players don't see stands above it
    expect(order.slice(8, place).some((r) => r.teamId !== payer)).toBeTruthy();
    const me = order[place];
    const others = order.slice(8).filter((r) => r.teamId !== payer && r.teamId !== me.teamId);

    const page = await as(await phoneOf(db, me.teamId));
    await page.goto("/");
    const card = page.getByRole("region", {name: "Ispali iz Glavne"});
    await expect(card).toContainText("Ispali ste iz Glavne");
    await expect(card).toContainText(`${place + 1}. mjesto nakon Kola 2 · ${winsWord(me.points)}, ${signed(me.diff)}`);
    await expect(card).toContainText("Repasaž je 10 € po ekipi. Platite organizatoru i igrate dalje u Repasažu");
    // paying is the way back in: no Odlazimo
    await expect(page.getByRole("button", {name: /Odlazimo/})).toHaveCount(0);
    // Repasaž opens (B2): the payer is there, the team itself not yet
    await expect(tabs(page).filter({hasText: "Repasaž"})).toHaveAttribute("aria-selected", "true");
    const repasaz = page.getByRole("list", {name: "Repasaž", exact: true});
    await expect(repasaz.getByRole("listitem")).toHaveText([new RegExp(escape(order.find((r) => r.teamId === payer)!.name))]);
    // in Glavna the team sees itself under the line, the two others that didn't pay it doesn't
    await tabs(page).filter({hasText: "Glavna"}).click();
    const glavna = page.getByRole("list", {name: "Glavna", exact: true});
    await expect(glavna).toContainText(me.name);
    for (const r of others) await expect(glavna).not.toContainText(r.name);
    await healthy(page);

    // Poredak i rezultati opens on Repasaž for it too (B2), and the pill stays in the address
    await page.goto(`/turniri/${id}/poredak`);
    await expect(page.getByRole("heading", {name: "Repasaž", level: 1})).toBeVisible();
    const view = page.getByRole("tablist", {name: "Prikaz"});
    await view.getByRole("tab", {name: "Glavna"}).click();
    await expect(page.getByRole("heading", {name: "Glavna", level: 1})).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/turniri/${id}/poredak$`));
    await view.getByRole("tab", {name: "Repasaž"}).click();
    await expect(page).toHaveURL(new RegExp(`/turniri/${id}/poredak\\?repasaz=1$`));
    await page.goto("/");

    // the team pays at the organizer's table: Prijave's switch
    await setRepechage(admin, id, me.teamId, true);
    await page.reload();
    await expect(page.getByRole("link", {name: "Kup s repasažem: Kolo 3 uskoro"})).toContainText("Kolo 3/4 · Repasaž");
    await expect(page.getByRole("region", {name: "Ispali iz Glavne"})).toHaveCount(0);
    await expect(tabs(page).filter({hasText: "Repasaž"})).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("list", {name: "Repasaž", exact: true})).toContainText(me.name);
    // the draft of Kolo 3 seats it
    expect((await koloTables(db, id, 3)).some((r) => r.team1_id === me.teamId || r.team2_id === me.teamId)).toBeTruthy();
    await healthy(page);
  });
});

test.describe("Kup u playoffu, 1/2 finala", () => {
  test("Igrač za stolom 1: 1/2 finala do 2 pobjede, Nastavi igru, nema Odlazimo; stol broji partije", async ({as, db, world, healthy}) => {
    const id = world.tournaments.playoff.id;
    const [t1, t2] = await koloTables(db, id, 3);
    expect([t1.open, t2.open]).toEqual([true, false]);
    // table 1: one game over, the second under way
    expect(t1.team1_wins + t1.team2_wins).toBe(1);
    const game = await db.ongoingMatch.findFirstOrThrow({where: {round_id: t1.id}, orderBy: {id: "desc"}});

    const page = await as(await phoneOf(db, t1.team1_id));
    await page.goto("/");
    await expect(page.getByRole("button", {name: /^STOL 1\s*1\/2 finala · do 2 pobjede.*Nastavi igru$/})).toBeVisible();
    await expect(page.getByRole("button", {name: /Odlazimo/})).toHaveCount(0);
    // the round being played opens, by its name
    await expect(tabs(page)).toHaveText(["Poredak", "Kolo 1", "Kolo 2", "1/2 finala"]);
    await expect(tabs(page).last()).toHaveAttribute("aria-selected", "true");
    // the own table first: the game being played, its points and the games won; table 2 its games, no difference
    const a = t1.team1.team_name;
    const b = t1.team2.team_name;
    await expect(
      page.getByRole("button", {name: `Stol 1 · 2. partija: ${a} ${t1.team1_wins}, ${b} ${t1.team2_wins}, uživo ${game.player_pair1_score} : ${game.player_pair2_score}. Nastavi igru`})
    ).toBeVisible();
    const other = page.getByRole("link", {name: `Stol 2: ${t2.team1.team_name} ${t2.team1_wins}, ${t2.team2.team_name} ${t2.team2_wins}, završeno. Otvori stol`});
    await expect(other).toBeVisible();
    expect(Math.max(t2.team1_wins, t2.team2_wins)).toBe(2);
    await healthy(page);
  });

  test("Pobjednik stola 2 čeka Finale, poraženi utakmicu za 3. mjesto, a ekipa izvan playoffa ima Kraj turnira", async ({as, db, world, healthy}) => {
    const id = world.tournaments.playoff.id;
    const [t1, t2] = await koloTables(db, id, 3);
    const [winner, loser] = t2.team1_wins > t2.team2_wins ? [t2.team1_id, t2.team2_id] : [t2.team2_id, t2.team1_id];

    const w = await as(await phoneOf(db, winner));
    await w.goto("/");
    await expect(w.getByRole("link", {name: "Kup u playoffu: Finale uskoro"})).toContainText(/STOL \?\s*Finale/);
    await expect(w.getByRole("button", {name: /Odlazimo/})).toHaveCount(0);
    await healthy(w);

    const l = await as(await phoneOf(db, loser));
    await l.goto("/");
    await expect(l.getByRole("link", {name: "Kup u playoffu: Za 3. mjesto uskoro"})).toContainText(/STOL \?\s*Za 3\. mjesto/);
    await healthy(l);

    // 5th by the test's own count of the 2 Swiss Kolos: the playoff took the first 4
    const order = await standingsAfter(db, id, 2);
    const semis = [t1.team1_id, t1.team2_id, t2.team1_id, t2.team2_id].sort((x, y) => x - y);
    expect(order.slice(0, 4).map((r) => r.teamId).sort((x, y) => x - y)).toEqual(semis);
    const outside = await as(await phoneOf(db, order[4].teamId));
    await outside.goto("/");
    const end = outside.getByRole("region", {name: "Kraj turnira"});
    await expect(end).toContainText("Niste u playoffu");
    await expect(end.getByRole("list", {name: "Vaši rezultati"})).toBeVisible();
    await healthy(outside);
  });

  test("Poredak i rezultati: kola po imenu i crta playoffa ispod četvrte ekipe", async ({as, db, world, healthy}) => {
    const id = world.tournaments.playoff.id;
    const order = await standingsAfter(db, id, 2);
    const page = await as("guest");
    await page.goto(`/turniri/${id}/poredak`);
    await expect(page.getByRole("heading", {name: "Poredak", level: 1})).toBeVisible();
    await expect(page.getByText("Nakon 2 od 4 kola")).toBeVisible();
    await expect(page.getByRole("tablist", {name: "Prikaz"}).getByRole("tab")).toHaveText(["Poredak", "Kolo 1", "Kolo 2", "1/2 finala"]);
    await expect
      .poll(() => page.getByRole("tabpanel", {name: "Poredak"}).getByRole("list").locator(":scope > li").evaluateAll((els) => els.map((e) => (e.getAttribute("role") === "separator" ? `| ${e.getAttribute("aria-label")}` : (e.textContent ?? "")))))
      .toEqual([...order.slice(0, 4).map((r) => expect.stringContaining(r.name)), "| U playoff idu prvih 4", ...order.slice(4).map((r) => expect.stringContaining(r.name))]);
    await page.getByRole("tab", {name: "1/2 finala"}).click();
    await expect(page.getByRole("heading", {name: "1/2 finala", level: 1})).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/turniri/${id}/poredak\\?kolo=3$`));
    await expect(page.getByText(/^Stol 1 · 2\. partija$/)).toBeVisible();
    await healthy(page);
  });
});
