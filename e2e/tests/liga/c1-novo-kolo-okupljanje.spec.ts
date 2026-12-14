// C1 · Novo kolo opens with the night's Okupljanje, on the phone (DECISIONS 153). On a day the league doesn't play, the
// navy Novo kolo card says when its next night opens; Novo kolo is that night (its date under the title) with its list,
// under a note that says when it opens, and Sve ekipe and Potvrdi dolazak can't be reached under it; Otvori Datume goes
// to Datumi. The league is the test's
// own (helpers/ekipeVeceri).
import {expect, test} from "../../helpers/fixtures";
import {dayMonth} from "../../helpers/makniVecer";
import {leagueNightNow, nextWeekOnly, selectedLeague} from "../../helpers/ekipeVeceri";

test("Novo kolo na mobitelu prije okupljanja: kartica kaže kad se otvara, a ekran je zaključan", async ({as, db, world, healthy}) => {
  test.skip(leagueNightNow().nearEight, "08:00 starts another night while the test runs");
  const league = await selectedLeague(db, world.accounts.player.id);
  try {
    await nextWeekOnly(db, league);
    const page = await as("admin");
    await page.goto(`/league/${league.id}/manage?view=teams`);
    const card = page.getByRole("link", {name: /^Novo kolo/});
    await expect(card).toContainText(new RegExp(`\\S+${dayMonth(league.nextWeek)} · otvara se u 18:30$`));
    await card.click();

    const lock = page.getByRole("status", {name: "Novo kolo je zaključano"});
    await expect(lock.getByRole("heading")).toHaveText(new RegExp(`^Okupljanje \\S+${dayMonth(league.nextWeek)} u\\s18:30$`));
    await expect(lock).toContainText("Liga večeras ne igra");
    await expect(lock).toContainText("Večer samo za odabrane · igraju 2 ekipe s popisa");
    // the night under the title is next week's
    await expect(page.getByText(new RegExp(`^\\s*·\\s*\\S+${dayMonth(league.nextWeek)}\\s*$`))).toBeVisible();
    // under it: next week's list (2 of 3) with its two teams to confirm, inert, so a tap on Sve ekipe or Potvrdi
    // dolazak can't land
    await expect(page.getByRole("region", {name: "Večer samo za odabrane"})).toContainText("Večer samo za odabrane · 2 od 3");
    const out = page.getByRole("list", {name: "Ekipe koje ne igraju"});
    await expect(out.getByRole("listitem")).toHaveCount(2);
    await expect(page.getByRole("button", {name: "Sve ekipe"}).click({trial: true, timeout: 2_000})).rejects.toThrow(/element is inert/);
    await expect(out.getByRole("button", {name: `Potvrdi dolazak: ${league.adut.name}`}).click({trial: true, timeout: 2_000})).rejects.toThrow(/element is inert/);
    await healthy(page);
    // Otvori Datume: next week's night is there, where the Okupljanje moves
    await lock.getByRole("link", {name: "Otvori Datume"}).click();
    await expect(page).toHaveURL(/view=dates/);
    await expect(page.getByRole("button", {name: new RegExp(`${dayMonth(league.nextWeek)}.*Uredi večer`)})).toBeVisible();
  } finally {
    await league.remove();
  }
});
