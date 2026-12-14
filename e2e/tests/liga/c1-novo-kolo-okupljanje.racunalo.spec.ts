// C1 · Novo kolo before the night's Okupljanje (DECISIONS 153, 154; the user, 14.12.: an admin confirmed a team on a
// Monday before the top 15 night, and Novo kolo offered every team of the league; then "dolazak i akcija samo disableni,
// a editiranje popisa dozvoljeno" and Kreiraj kolo opens a dialog with Otvori Datume and Odustani). On a day the league
// doesn't play, Novo kolo on the computer is its next night with that night's list and a note that says when Dolazak and
// Kreiraj open; Potvrdi dolazak is disabled, Dodaj works, and the server refuses Potvrdi dolazak and Kreiraj kolo. Once
// the night opens (here: tonight's night added with Okupljanje 00:00) the open page lets Potvrdi dolazak through by
// itself. The league is the test's own (helpers/ekipeVeceri).
import {expect, test} from "../../helpers/fixtures";
import {dayMonth} from "../../helpers/makniVecer";
import {leagueNightNow, nextWeekOnly, selectedLeague} from "../../helpers/ekipeVeceri";

test("Novo kolo prije okupljanja: dolazak onemogućen, popis se uređuje, Kreiraj kolo otvara prozor", async ({as, api, db, world, healthy}) => {
  test.skip(leagueNightNow().nearEight, "08:00 starts another night while the test runs");
  const league = await selectedLeague(db, world.accounts.player.id);
  const nextWeek = new Date(`${league.nextWeek}T00:00:00.000Z`);
  try {
    await nextWeekOnly(db, league);
    const page = await as("admin");
    await page.goto(`/league/${league.id}/manage?view=create`);
    const note = page.getByRole("status", {name: "Okupljanje"});
    await expect(note).toContainText(new RegExp(`Okupljanje \\S+${dayMonth(league.nextWeek)} u\\s18:30`));
    await expect(note).toContainText("Liga večeras ne igra, ovo je njezina sljedeća večer.");

    // next week's night with its list: 2 of 3 on it, Kvarta last and off it
    await expect(page.getByRole("region", {name: "Večeras", exact: true})).toContainText(/2 od 3\s*Na popisu večeri/);
    const table = page.getByRole("region", {name: "Ekipe večeras"});
    const rows = table.getByRole("listitem");
    await expect(rows).toHaveCount(3);
    await expect(rows.last()).toHaveAccessibleName(league.kvarta.name);
    // Potvrdi dolazak waits for the Okupljanje
    const confirm = table.getByRole("button", {name: `Potvrdi dolazak: ${league.adut.name}`});
    await expect(confirm).toBeDisabled();
    await expect(confirm).toHaveAttribute("title", new RegExp(`^Dolazak od okupljanja, \\S+${dayMonth(league.nextWeek)} u 18:30$`));
    // the list doesn't: Dodaj puts Kvarta on next week's list
    await table.getByRole("button", {name: `Dodaj na popis večeri: ${league.kvarta.name}`}).click();
    await expect(table.getByRole("button", {name: `Makni s popisa večeri: ${league.kvarta.name}`})).toBeVisible();
    await expect(page.getByRole("region", {name: "Večeras", exact: true})).toContainText(/3 od 3\s*Na popisu večeri/);
    await expect.poll(() => db.leagueNightSelected.count({where: {league_id: league.id, night: nextWeek}})).toBe(3);

    // Kreiraj kolo says when; Odustani closes it
    const create = page.getByRole("button", {name: /^Kreiraj kolo/});
    await expect(create).toBeEnabled();
    await create.click();
    const wait = page.getByRole("dialog", {name: new RegExp(`^Okupljanje \\S+${dayMonth(league.nextWeek)} u\\s18:30$`)});
    await expect(wait).toContainText("Liga večeras ne igra");
    await expect(wait).toContainText("Igra se večeras? Dodaj večer u Datumima.");
    await wait.getByRole("button", {name: "Odustani"}).click();
    await expect(wait).toHaveCount(0);

    // the server says the same to a page that doesn't know yet: Potvrdi dolazak and Kreiraj kolo
    const refusal = new RegExp(`^Liga večeras ne igra\\. Dolasci i kolo čekaju okupljanje, \\S+${dayMonth(league.nextWeek)} u 18:30\\.$`);
    const admin = await api("admin");
    const arrive = await admin.post(`/api/leagues/${league.id}/arrivals`, {data: {team_ids: [league.adut.id], here: true}});
    expect(arrive.status()).toBe(400);
    expect((await arrive.json()).error).toMatch(refusal);
    const made = await admin.post("/api/rounds/generate-multiple", {data: {league_id: league.id, present_teams: [league.adut.id, league.bura.id]}});
    expect(made.status()).toBe(400);
    expect((await made.json()).error).toMatch(refusal);
    expect(await db.leagueArrival.count({where: {league_id: league.id}})).toBe(0);
    expect(await db.leagueRound.count({where: {league_id: league.id}})).toBe(0);
    await healthy(page);

    // Otvori Datume, where the Okupljanje moves or tonight's night is added
    await create.click();
    await wait.getByRole("button", {name: "Otvori Datume"}).click();
    await expect(page.getByRole("button", {name: new RegExp(`^Uredi večer .*${dayMonth(league.nextWeek)}`)})).toBeVisible();
  } finally {
    await league.remove();
  }
});

test("Novo kolo koje čeka okupljanje samo pusti dolazak kad večer počne, bez osvježavanja", async ({as, db, world, healthy}) => {
  test.skip(leagueNightNow().nearEight, "08:00 starts another night while the test runs");
  const league = await selectedLeague(db, world.accounts.player.id);
  try {
    await nextWeekOnly(db, league);
    const page = await as("admin");
    await page.goto(`/league/${league.id}/manage?view=create`);
    const note = page.getByRole("status", {name: "Okupljanje"});
    await expect(note).toBeVisible();
    // tonight's night, its Okupljanje already past: Novo kolo's poll (every 15 s) finds it open
    await db.leagueNight.create({data: {league_id: league.id, night: new Date(`${league.tonight}T00:00:00.000Z`), gathering_time: "00:00"}});
    await expect(note).toHaveCount(0, {timeout: 25_000});
    // tonight every team of the league plays, and Potvrdi dolazak works
    const table = page.getByRole("region", {name: "Ekipe večeras"});
    await expect(table.getByRole("listitem")).toHaveCount(3);
    await table.getByRole("button", {name: `Potvrdi dolazak: ${league.kvarta.name}`}).click();
    await expect(table.getByRole("listitem", {name: league.kvarta.name, exact: true})).toContainText(/Tu · \d{1,2}:\d{2}/);
    await expect.poll(() => db.leagueArrival.count({where: {league_id: league.id, team_id: league.kvarta.id}})).toBe(1);
    await healthy(page);
  } finally {
    await league.remove();
  }
});
