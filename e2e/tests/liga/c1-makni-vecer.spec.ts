// C1 · Upravljanje ligom · Datumi on the phone (#113): Makni večer on a night teams have already said Tu smo for asks
// "Maknuti večer?" with how many are in; Odustani keeps the night, Makni večer in the sheet removes it. An empty night
// still goes at once (DECISIONS: removing an empty night isn't asked). The league is the test's own (helpers/makniVecer).
import {expect, test} from "../../helpers/fixtures";
import {dayMonth, nightsLeague} from "../../helpers/makniVecer";

test("Makni večer na večeri za koju su ekipe rekle Tu smo prvo pita koliko ih je, prazna večer odlazi odmah (#113)", async ({as, db, healthy}) => {
  const league = await nightsLeague(db, `m${Date.now()}`);
  try {
    const page = await as("admin");
    await page.goto(`/league/${league.id}/manage?view=dates`);
    const row = (date: string) => page.getByRole("button", {name: new RegExp(`${dayMonth(date)}.*Uredi večer`)});

    // the empty night: no question, it is gone
    await row(league.empty).click();
    await page.getByRole("button", {name: "Makni večer"}).click();
    await expect(row(league.empty)).toHaveCount(0);
    await expect(page.getByRole("dialog", {name: "Maknuti večer?"})).toHaveCount(0);
    await expect.poll(league.dates).toEqual([league.withArrivals]);

    // two teams are in (the third left): asked first, Odustani keeps it
    await row(league.withArrivals).click();
    await page.getByRole("button", {name: "Makni večer"}).click();
    const ask = page.getByRole("dialog", {name: "Maknuti večer?"});
    await expect(ask).toContainText(`2 ekipe su potvrdile dolazak na večer`);
    await ask.getByRole("button", {name: "Odustani"}).click();
    await expect(ask).toBeHidden();
    await expect(row(league.withArrivals)).toBeVisible();
    expect(await league.dates()).toEqual([league.withArrivals]);

    // asked again, and confirmed: the night goes
    await row(league.withArrivals).click();
    await page.getByRole("button", {name: "Makni večer"}).click();
    await ask.getByRole("button", {name: "Makni večer"}).click();
    await expect(ask).toBeHidden();
    await expect(row(league.withArrivals)).toHaveCount(0);
    await expect.poll(league.dates).toEqual([]);
    await healthy(page);
  } finally {
    await league.remove();
  }
});
