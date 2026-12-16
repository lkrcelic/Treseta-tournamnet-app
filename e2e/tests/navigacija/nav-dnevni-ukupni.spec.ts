// Dnevni poredak of a league has Ukupni poredak as its first tab, on every night, so a player who opened a night from
// Natjecanja without being in the league (here bez.ekipe, a player with no team) reads the season table there; the
// tab stays in the address.
import {expect, test} from "../../helpers/fixtures";

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

test("igrač koji nije u ligi otvori prošlu večer lige iz Natjecanja i na prvoj kartici Dnevnog poretka čita Ukupni poredak lige", async ({as, api, world, healthy}) => {
  const league = world.leagues.current;
  const res = await (await api("guest")).get(`/api/leagues/${league.id}/standings`);
  expect(res.status()).toBe(200);
  const season: {team: {team_name: string}}[] = (await res.json()).standings;
  expect(season.length, "the seed's league has a season table").toBeGreaterThan(3);

  const page = await as(world.accounts.noTeam.username);
  await page.goto("/natjecanja?prikaz=zavrseno");
  await page.getByRole("tabpanel").getByRole("link", {name: new RegExp(`^${escape(league.name)}, .*okupljanje`)}).first().click();
  await expect(page).toHaveURL(new RegExp(`/league/${league.id}/daily-standings\\?date=\\d{4}-\\d{2}-\\d{2}$`));

  // the tabs: Ukupni poredak first, then the night's table (open), then the Kolos
  const tabs = page.getByRole("tablist", {name: "Prikaz"}).getByRole("tab");
  await expect(tabs.first()).toHaveText("Ukupni poredak");
  await expect(tabs.nth(1)).toHaveText("Tablica okupljanja");
  await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");

  await tabs.first().click();
  await expect(page).toHaveURL(/[?&]tab=ukupni/);
  const panel = page.getByRole("tabpanel", {name: "Ukupni poredak"});
  // the season's leader on the podium, everyone after the third in the list under it
  await expect(panel.getByRole("list", {name: "Prva tri mjesta"}).getByRole("listitem").first()).toContainText(season[0].team.team_name);
  await expect(panel.getByRole("listitem")).toHaveCount(season.length);
  await healthy(page);

  // the tab is in the address: a reload opens it again
  await page.reload();
  await expect(page.getByRole("tablist", {name: "Prikaz"}).getByRole("tab", {selected: true})).toHaveText("Ukupni poredak");
  await expect(page.getByRole("tabpanel", {name: "Ukupni poredak"}).getByRole("listitem")).toHaveCount(season.length);
});
