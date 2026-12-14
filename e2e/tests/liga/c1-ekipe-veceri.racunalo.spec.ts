// C1 · Ekipe večeri on the computer (DECISIONS 147, Claude Design "Ekipe večeri" frame 2 and K2): Datumi · Uredi večer
// makes tonight's night one for selected teams (Samo odabrane, Kvarta switched off) and the list says Igraju 2 ekipe;
// Novo kolo then has Popis večeri: Na popisu with Makni, Izvan popisa with Dodaj, the teams off the list last with no
// Akcija, the tile N od M · Na popisu večeri and the filter Izvan popisa. Dodaj puts Kvarta on the list (it can be
// confirmed then); Makni takes Adut off though it came, and its arrival no longer counts as Tu. The league is the
// test's own (helpers/ekipeVeceri).
import {expect, test} from "../../helpers/fixtures";
import {dayMonth} from "../../helpers/makniVecer";
import {leagueNightNow, selectedLeague} from "../../helpers/ekipeVeceri";

test("Popis večeri: Samo odabrane u Datumima, pa Dodaj i Makni u Novom kolu", async ({as, db, world, healthy}) => {
  test.skip(leagueNightNow().nearEight, "08:00 starts another night while the test runs");
  const league = await selectedLeague(db, world.accounts.player.id);
  try {
    const page = await as("admin");
    await page.goto(`/league/${league.id}/manage?view=dates`);
    const date = page.getByRole("button", {name: new RegExp(`^Uredi večer .*${dayMonth(league.tonight)}`)});
    await date.click();
    const card = page.getByRole("region", {name: "Uredi večer"});
    const who = card.getByRole("group", {name: "Tko igra ovu večer"});
    await expect(who).toContainText("Ovu večer vide i igraju sve ekipe lige");
    await who.getByRole("radio", {name: "Samo odabrane"}).click();
    await expect(who.getByRole("button", {name: "Odaberi prvih 3"})).toBeVisible();
    await who.getByRole("switch", {name: league.kvarta.name}).click();
    await expect(who).toContainText("2 / 3 igra");
    await expect(card.getByRole("button", {name: "Dodaj drugu lokaciju"})).toBeDisabled();
    await card.getByRole("button", {name: "Spremi"}).click();
    await expect(card.getByRole("button", {name: "Spremljeno ✓"})).toBeVisible();
    await expect(date).toContainText("Igraju 2 ekipe");
    await healthy(page);

    // Novo kolo: Popis večeri between the team and Dolazak, Kvarta last and off the list
    await page.goto(`/league/${league.id}/manage?view=create`);
    const tiles = page.getByRole("region", {name: "Večeras", exact: true});
    await expect(tiles).toContainText(/2 od 3\s*Na popisu večeri/);
    const table = page.getByRole("region", {name: "Ekipe večeras"});
    const rows = table.getByRole("listitem");
    await expect(rows.last()).toHaveAccessibleName(league.kvarta.name);
    const row = (name: string) => table.getByRole("listitem", {name, exact: true});
    await expect(row(league.kvarta.name)).toContainText(/Izvan popisa\s*Dodaj\s*Nije potvrdila$/);
    // Popis večeri's (i) says how the list changes here, Dolazak's that only listed teams play
    await table.getByRole("button", {name: "O stupcu Popis večeri"}).hover();
    await expect(page.getByRole("tooltip").filter({hasText: "Popis večeri dorađuješ ovdje gumbima Dodaj i Makni; ekipa izvan popisa ne igra kolo."})).toBeVisible();
    await table.getByRole("button", {name: "O stupcu Dolazak"}).hover();
    await expect(page.getByRole("tooltip").filter({hasText: "Kolo igraju ekipe koje su tu i na popisu su."})).toBeVisible();
    await page.mouse.move(0, 0);
    await expect(row(league.kvarta.name).getByRole("button", {name: `Potvrdi dolazak: ${league.kvarta.name}`})).toHaveCount(0);
    await expect(row(league.adut.name)).toContainText(/Na popisu\s*Makni\s*Nije potvrdila\s*Potvrdi dolazak$/);
    await page.getByRole("radiogroup", {name: "Prikaz ekipa"}).getByRole("radio", {name: /^Izvan popisa/}).click();
    await expect(rows).toHaveCount(1);
    await page.getByRole("radiogroup", {name: "Prikaz ekipa"}).getByRole("radio", {name: /^Sve/}).click();

    // Dodaj: Kvarta is on the list and can be confirmed
    await row(league.kvarta.name).getByRole("button", {name: `Dodaj na popis večeri: ${league.kvarta.name}`}).click();
    await expect(row(league.kvarta.name)).toContainText(/Na popisu\s*Makni/);
    await expect(tiles).toContainText(/3 od 3\s*Na popisu večeri/);
    await expect(row(league.kvarta.name).getByRole("button", {name: `Potvrdi dolazak: ${league.kvarta.name}`})).toBeEnabled();

    // Makni: Adut came, then is taken off; its arrival stays but no longer counts
    await row(league.adut.name).getByRole("button", {name: `Potvrdi dolazak: ${league.adut.name}`}).click();
    await expect(row(league.adut.name)).toContainText(/Tu · \d{1,2}:\d{2}/);
    await expect(tiles).toContainText(/^1\s*Tu\s*\d/);
    await row(league.adut.name).getByRole("button", {name: `Makni s popisa večeri: ${league.adut.name}`}).click();
    await expect(row(league.adut.name)).toContainText(/Izvan popisa\s*Dodaj\s*Tu · \d{1,2}:\d{2}$/);
    await expect(rows.last()).toHaveAccessibleName(league.adut.name);
    await expect(tiles).toContainText(/^0\s*Tu\s*\d/);
    await expect(page.getByRole("button", {name: /^Kreiraj kolo/})).toBeDisabled();
    await expect.poll(async () => (await db.leagueNightSelected.findMany({where: {league_id: league.id}, select: {team_id: true}})).map((r) => r.team_id).sort()).toEqual(
      [league.bura.id, league.kvarta.id].sort()
    );
    await healthy(page);
  } finally {
    await league.remove();
  }
});
