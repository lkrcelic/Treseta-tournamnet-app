// C1 · Novo kolo before the night's Okupljanje, on the phone (DECISIONS 153, 154). On a day the league doesn't play, the
// navy Novo kolo card says when its next night gathers; Novo kolo is that night (its date under the title) with its list
// and a note that says when Dolazak and Kreiraj open. Potvrdi dolazak is disabled, Dodaj on the list works, and Kreiraj
// opens a dialog with Odustani and Otvori Datume. The league is the test's own (helpers/ekipeVeceri).
import {expect, test} from "../../helpers/fixtures";
import {dayMonth} from "../../helpers/makniVecer";
import {leagueNightNow, nextWeekOnly, selectedLeague} from "../../helpers/ekipeVeceri";

test("Novo kolo na mobitelu prije okupljanja: dolazak čeka, popis se uređuje, Kreiraj kaže kad", async ({as, db, world, healthy}) => {
  test.skip(leagueNightNow().nearEight, "08:00 starts another night while the test runs");
  const league = await selectedLeague(db, world.accounts.player.id);
  try {
    await nextWeekOnly(db, league);
    const page = await as("admin");
    await page.goto(`/league/${league.id}/manage?view=teams`);
    const card = page.getByRole("link", {name: /^Novo kolo/});
    await expect(card).toContainText(new RegExp(`\\S+${dayMonth(league.nextWeek)} · okupljanje u 18:30$`));
    await card.click();

    // the night under the title is next week's, and the note says when Dolazak and Kreiraj open
    await expect(page.getByText(new RegExp(`^\\s*·\\s*\\S+${dayMonth(league.nextWeek)}\\s*$`))).toBeVisible();
    const note = page.getByRole("status", {name: "Okupljanje"});
    await expect(note).toContainText(new RegExp(`Okupljanje \\S+${dayMonth(league.nextWeek)} u\\s18:30`));
    await expect(note).toContainText("Liga večeras ne igra, ovo je njezina sljedeća večer.");
    // next week's list (2 of 3): its two teams wait, Potvrdi dolazak disabled until the Okupljanje
    await expect(page.getByRole("region", {name: "Večer samo za odabrane"})).toContainText("Večer samo za odabrane · 2 od 3");
    const out = page.getByRole("list", {name: "Ekipe koje ne igraju"});
    await expect(out.getByRole("listitem")).toHaveCount(2);
    const confirm = out.getByRole("button", {name: `Potvrdi dolazak: ${league.adut.name}`});
    await expect(confirm).toBeDisabled();
    await expect(confirm).toHaveAttribute("title", new RegExp(`^Dolazak od okupljanja, \\S+${dayMonth(league.nextWeek)} u 18:30$`));

    // the list changes already: Dodaj puts Kvarta on next week's list
    await page.getByRole("button", {name: "Sve ekipe"}).click();
    const sheet = page.getByRole("dialog", {name: "Tko igra večeras?"});
    await sheet.getByRole("button", {name: `Dodaj na popis večeri: ${league.kvarta.name}`}).click();
    await expect(sheet.getByRole("button", {name: `Makni s popisa večeri: ${league.kvarta.name}`})).toBeVisible();
    await expect.poll(() => db.leagueNightSelected.count({where: {league_id: league.id, night: new Date(`${league.nextWeek}T00:00:00.000Z`)}})).toBe(3);
    await sheet.getByRole("button", {name: "Gotovo"}).click();
    await expect(page.getByRole("region", {name: "Večer samo za odabrane"})).toContainText("Večer samo za odabrane · 3 od 3");

    // Kreiraj says when, Odustani closes it, Otvori Datume goes to next week's night
    const create = page.getByRole("button", {name: /^Kreiraj/});
    await create.click();
    const wait = page.getByRole("dialog", {name: new RegExp(`^Okupljanje \\S+${dayMonth(league.nextWeek)} u\\s18:30$`)});
    await expect(wait).toContainText("Liga večeras ne igra");
    await wait.getByRole("button", {name: "Odustani"}).click();
    await expect(wait).toHaveCount(0);
    expect(await db.leagueRound.count({where: {league_id: league.id}})).toBe(0);
    await healthy(page);
    await create.click();
    await wait.getByRole("button", {name: "Otvori Datume"}).click();
    await expect(page).toHaveURL(/view=dates/);
    await expect(page.getByRole("button", {name: new RegExp(`${dayMonth(league.nextWeek)}.*Uredi večer`)})).toBeVisible();
  } finally {
    await league.remove();
  }
});
