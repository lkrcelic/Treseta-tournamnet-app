// C1 · Novo kolo opens with the night's Okupljanje (DECISIONS 153; the user, 14.12.: an admin confirmed a team on a
// Monday before the top 15 night, and Novo kolo offered every team of the league). On a day the league doesn't play,
// Novo kolo on the computer is its next night with that night's list, under a note that says when it opens and links
// to Datumi; nothing under the note takes a click, and the server refuses the admin's Potvrdi dolazak, Dodaj and
// Kreiraj kolo too. Once the night opens (here: tonight's night added with Okupljanje 00:00) the open page unlocks by
// itself. The league is the test's own (helpers/ekipeVeceri).
import {expect, test} from "../../helpers/fixtures";
import {dayMonth} from "../../helpers/makniVecer";
import {leagueNightNow, nextWeekOnly, selectedLeague} from "../../helpers/ekipeVeceri";

test("Novo kolo prije okupljanja: sljedeća večer s popisom, a ispod se ništa ne može kliknuti", async ({as, api, db, world, healthy}) => {
  test.skip(leagueNightNow().nearEight, "08:00 starts another night while the test runs");
  const league = await selectedLeague(db, world.accounts.player.id);
  try {
    await nextWeekOnly(db, league);
    const page = await as("admin");
    await page.goto(`/league/${league.id}/manage?view=create`);
    const lock = page.getByRole("status", {name: "Novo kolo je zaključano"});
    await expect(lock).toContainText("Liga večeras ne igra");
    await expect(lock.getByRole("heading")).toHaveText(new RegExp(`^Okupljanje \\S+${dayMonth(league.nextWeek)} u\\s18:30$`));
    await expect(lock).toContainText("Večer samo za odabrane · igraju 2 ekipe s popisa");

    // under it, next week's night with its list: 2 of 3 on it, Kvarta last and off it; all of it inert, so a click
    // can't land
    const tiles = page.getByRole("region", {name: "Večeras", exact: true});
    await expect(tiles).toContainText(/2 od 3\s*Na popisu večeri/);
    await expect(tiles).toHaveAttribute("inert", "");
    const table = page.getByRole("region", {name: "Ekipe večeras"});
    await expect(table).toHaveAttribute("inert", "");
    const rows = table.getByRole("listitem");
    await expect(rows).toHaveCount(3);
    await expect(rows.last()).toHaveAccessibleName(league.kvarta.name);
    const confirm = table.getByRole("button", {name: `Potvrdi dolazak: ${league.adut.name}`});
    await expect(confirm.click({trial: true, timeout: 2_000})).rejects.toThrow(/element is inert/);
    await expect(table.getByRole("button", {name: `Dodaj na popis večeri: ${league.kvarta.name}`}).click({trial: true, timeout: 2_000})).rejects.toThrow(
      /element is inert/
    );

    // the server says the same to a page that doesn't know yet: Potvrdi dolazak, Dodaj and Kreiraj kolo
    const refusal = new RegExp(`^Liga večeras ne igra\\. Novo kolo se otvara s okupljanjem, \\S+${dayMonth(league.nextWeek)} u 18:30\\.$`);
    const admin = await api("admin");
    const arrive = await admin.post(`/api/leagues/${league.id}/arrivals`, {data: {team_ids: [league.adut.id], here: true}});
    expect(arrive.status()).toBe(400);
    expect((await arrive.json()).error).toMatch(refusal);
    const add = await admin.post(`/api/leagues/${league.id}/night-list`, {data: {team_ids: [league.kvarta.id], on: true}});
    expect(add.status()).toBe(400);
    expect((await add.json()).error).toMatch(refusal);
    const create = await admin.post("/api/rounds/generate-multiple", {data: {league_id: league.id, present_teams: [league.adut.id, league.bura.id]}});
    expect(create.status()).toBe(400);
    expect((await create.json()).error).toMatch(refusal);
    expect(await db.leagueArrival.count({where: {league_id: league.id}})).toBe(0);
    expect(await db.leagueNightSelected.count({where: {league_id: league.id}})).toBe(2);
    expect(await db.leagueRound.count({where: {league_id: league.id}})).toBe(0);
    await healthy(page);

    // Otvori Datume, where the Okupljanje moves or tonight's night is added
    await lock.getByRole("button", {name: "Otvori Datume"}).click();
    await expect(page.getByRole("button", {name: new RegExp(`^Uredi večer .*${dayMonth(league.nextWeek)}`)})).toBeVisible();
  } finally {
    await league.remove();
  }
});

test("Novo kolo koje čeka okupljanje samo se otključa kad večer počne, bez osvježavanja", async ({as, db, world, healthy}) => {
  test.skip(leagueNightNow().nearEight, "08:00 starts another night while the test runs");
  const league = await selectedLeague(db, world.accounts.player.id);
  try {
    await nextWeekOnly(db, league);
    const page = await as("admin");
    await page.goto(`/league/${league.id}/manage?view=create`);
    const lock = page.getByRole("status", {name: "Novo kolo je zaključano"});
    await expect(lock).toBeVisible();
    // tonight's night, its Okupljanje already past: Novo kolo's poll (every 15 s) finds it open
    await db.leagueNight.create({data: {league_id: league.id, night: new Date(`${league.tonight}T00:00:00.000Z`), gathering_time: "00:00"}});
    await expect(lock).toHaveCount(0, {timeout: 25_000});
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
