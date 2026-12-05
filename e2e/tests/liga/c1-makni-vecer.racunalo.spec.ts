// C1 · Upravljanje ligom · Datumi on the computer (#113): the list's Ukloni večer on a night teams have already said
// Tu smo for asks "Maknuti večer?" with how many are in, Odustani keeps it and Makni večer removes it; an empty night
// goes at once. The league is the test's own (helpers/makniVecer).
import {expect, test} from "../../helpers/fixtures";
import {dayMonth, nightsLeague} from "../../helpers/makniVecer";

test("Ukloni večer na računalu pita za večer s potvrđenim dolascima, praznu miče odmah (#113)", async ({as, db, healthy}) => {
  const league = await nightsLeague(db, `r${Date.now()}`);
  try {
    const page = await as("admin");
    await page.goto(`/league/${league.id}/manage?view=dates`);
    const trash = (date: string) => page.getByRole("button", {name: new RegExp(`^Ukloni večer .*${dayMonth(date)}`)});

    await expect(trash(league.empty)).not.toHaveAttribute("aria-haspopup");
    await trash(league.empty).click();
    await expect(trash(league.empty)).toHaveCount(0);
    await expect.poll(league.dates).toEqual([league.withArrivals]);

    await trash(league.withArrivals).click();
    const ask = page.getByRole("dialog", {name: "Maknuti večer?"});
    await expect(ask).toContainText("2 ekipe su potvrdile dolazak na večer");
    await ask.getByRole("button", {name: "Odustani"}).click();
    await expect(ask).toBeHidden();
    expect(await league.dates()).toEqual([league.withArrivals]);

    await trash(league.withArrivals).click();
    await ask.getByRole("button", {name: "Makni večer"}).click();
    await expect(ask).toBeHidden();
    await expect(trash(league.withArrivals)).toHaveCount(0);
    await expect.poll(league.dates).toEqual([]);
    await healthy(page);
  } finally {
    await league.remove();
  }
});
