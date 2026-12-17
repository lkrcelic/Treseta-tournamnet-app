// Dnevni poredak of a league has Ukupni poredak as its first tab, on every night, so a player who opened a night from
// Natjecanja without being in the league (here bez.ekipe, a player with no team), through the night's start screen
// and its Okupljanja (DECISIONS 176), reads the season table there, as it was after the night shown; the tab stays in
// the address and on another date.
import {expect, test} from "../../helpers/fixtures";

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

test("igrač koji nije u ligi otvori prošlu večer lige iz Natjecanja i na prvoj kartici Dnevnog poretka čita Ukupni poredak lige", async ({as, api, world, healthy}) => {
  const league = world.leagues.current;
  const page = await as(world.accounts.noTeam.username);
  await page.goto("/natjecanja?prikaz=zavrseno");
  await page.getByRole("tabpanel").getByRole("link", {name: new RegExp(`^${escape(league.name)}, .*okupljanje`)}).first().click();
  // the night's start screen, then its Okupljanja: that night's Dnevni poredak
  await expect(page).toHaveURL(new RegExp(`/league/${league.id}/okupljanje/\\d{4}-\\d{2}-\\d{2}$`));
  const night = page.url().split("/").pop()!;
  await page.getByRole("navigation", {name: "Liga"}).getByRole("link", {name: /^Okupljanja/}).click();
  await expect(page).toHaveURL(new RegExp(`/league/${league.id}/daily-standings\\?date=${night}$`));

  // the season table as it was after that night
  const res = await (await api("guest")).get(`/api/leagues/${league.id}/standings?date=${night}`);
  expect(res.status()).toBe(200);
  const season: {team: {team_name: string}}[] = (await res.json()).standings;
  expect(season.length, "the seed's league has a season table").toBeGreaterThan(3);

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

type SeasonRow = {team: {team_name: string}; rounds_played: number; wins: number};

test("strelice datuma na kartici Ukupni poredak ostaju na njoj i pokazuju ukupni poredak kakav je bio nakon te večeri", async ({as, api, world, healthy}) => {
  const league = world.leagues.current;
  const guest = await api("guest");
  const season = async (date?: string): Promise<SeasonRow[]> => {
    const res = await guest.get(`/api/leagues/${league.id}/standings${date ? `?date=${date}` : ""}`);
    expect(res.status()).toBe(200);
    return (await res.json()).standings;
  };
  // the league's nights (a signed-in read): the latest and the one before it
  const nights: string[] = await (await (await api("player")).get(`/api/leagues/${league.id}/round-dates`)).json();
  expect(nights.length, "the seed's league has played nights").toBeGreaterThan(1);
  const [prev, latest] = nights.slice(-2);
  const page = await as(world.accounts.noTeam.username);
  await page.goto(`/league/${league.id}/daily-standings?date=${latest}&tab=ukupni`);
  const tabs = page.getByRole("tablist", {name: "Prikaz"});
  await expect(tabs.getByRole("tab", {selected: true})).toHaveText("Ukupni poredak");
  const panel = page.getByRole("tabpanel", {name: "Ukupni poredak"});
  const leader = panel.getByRole("list", {name: "Prva tri mjesta"}).getByRole("listitem").first();
  const now = await season();
  await expect(leader).toContainText(now[0].team.team_name);

  // a night back: the tab stays, the date is in the address, and the page reads the season table after that night,
  // fewer tables played than now
  const read = page.waitForResponse((r) => r.url().endsWith(`/api/leagues/${league.id}/standings?date=${prev}`));
  await page.getByRole("button", {name: "Prethodni datum"}).click();
  await expect(page).toHaveURL(new RegExp(`\\?date=${prev}&tab=ukupni$`));
  expect((await read).status()).toBe(200);
  const then = await season(prev);
  const played = (rows: SeasonRow[]) => rows.reduce((n, r) => n + r.rounds_played, 0);
  expect(played(then), "the table after an earlier night counts fewer tables").toBeLessThan(played(now));
  // a team that played tables on the latest night (its name in no other team's): its row says how many it had then
  const tables = (rows: SeasonRow[], name: string) => rows.find((r) => r.team.team_name === name)!.rounds_played;
  const moved = now.map((r) => r.team.team_name).find((name) => tables(then, name) !== tables(now, name) && now.filter((o) => o.team.team_name.includes(name)).length === 1);
  expect(moved, "a team played on the latest night").toBeTruthy();
  const row = panel.getByRole("listitem").filter({hasText: moved!});
  await expect(row).toContainText(new RegExp(`(?<!\\d)${tables(then, moved!)} OK`));
  await expect(tabs.getByRole("tab", {selected: true})).toHaveText("Ukupni poredak");
  await expect(leader).toContainText(then[0].team.team_name);
  await expect(leader).toContainText(new RegExp(`\\b${then[0].wins}\\s*POB`));
  await healthy(page);

  // and forward again: the table now
  await page.getByRole("button", {name: "Sljedeći datum"}).click();
  await expect(page).toHaveURL(new RegExp(`\\?date=${latest}&tab=ukupni$`));
  await expect(tabs.getByRole("tab", {selected: true})).toHaveText("Ukupni poredak");
  await expect(leader).toContainText(now[0].team.team_name);
  await expect(leader).toContainText(new RegExp(`\\b${now[0].wins}\\s*POB`));
  await expect(row).toContainText(new RegExp(`(?<!\\d)${tables(now, moved!)} OK`));
});

test("zadnja večer lige koja je završila: Ukupni poredak u Dnevnom poretku ima promjenu mjesta, a sadašnji Ukupni poredak nema", async ({as, api, world, healthy}) => {
  const league = world.leagues.past1;
  const nights: string[] = await (await (await api("player")).get(`/api/leagues/${league.id}/round-dates`)).json();
  expect(nights.length, "the finished league has played nights").toBeGreaterThan(1);
  const last = nights[nights.length - 1];
  // the API: that night's table has its +/− since the night before, the table now has none (DECISIONS 104)
  const guest = await api("guest");
  const dated = await (await guest.get(`/api/leagues/${league.id}/standings?date=${last}`)).json();
  expect([dated.showMovement, dated.movementSince]).toEqual([true, nights[nights.length - 2]]);
  expect((await (await guest.get(`/api/leagues/${league.id}/standings`)).json()).showMovement).toBe(false);

  const page = await as(world.accounts.noTeam.username);
  await page.goto(`/league/${league.id}/daily-standings?date=${last}&tab=ukupni`);
  const panel = page.getByRole("tabpanel", {name: "Ukupni poredak"});
  await expect(panel.getByRole("list", {name: "Prva tri mjesta"})).toBeVisible();
  // every team that played by then has its mark (▲, ▼ or – with what it means)
  const marks = panel.getByLabel(/(od|kao) prošle večeri$/);
  await expect(marks.first()).toBeVisible();
  await expect(marks).toHaveCount(dated.standings.filter((r: {movement: number | null}) => r.movement != null).length);
  await healthy(page);

  // the league's own Ukupni poredak, the table now, keeps no +/− once the league is over
  await page.goto(`/league/${league.id}/standings`);
  await expect(page.getByRole("list", {name: "Prva tri mjesta"})).toBeVisible();
  await expect(page.getByLabel(/(od|kao) prošle večeri$/)).toHaveCount(0);
});
