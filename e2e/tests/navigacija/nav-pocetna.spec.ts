// Početna on the phone in its three statuses (REDESIGN_PLAN.md package 2, DECISIONS 109): 1 for a guest (Trešeta blok,
// Lige i turniri, Sljedeća natjecanja), 2 for a player signed up for something coming (a blue card per competition,
// then Sljedeća natjecanja), 3 while one of the player's competitions is played (its blue box on top). The old switch
// Turniri · Liga, the tiles, the Burza card and the sponsors are gone.
import {expect, test} from "../../helpers/fixtures";
import {ONBOARDED} from "../../helpers/db";
import type {Page} from "@playwright/test";

// what no status has any more
async function expectNoOldParts(page: Page) {
  await expect(page.getByRole("tablist", {name: "Početna"})).toHaveCount(0);
  await expect(page.getByRole("navigation", {name: "Izbornik"})).toHaveCount(0);
  await expect(page.getByRole("link", {name: /^Burza igrača/})).toHaveCount(0);
  await expect(page.getByRole("region", {name: /[Ss]ponzor/})).toHaveCount(0);
}

test("a guest's Početna is status 1: Trešeta blok, Lige i turniri and the next competitions, with Sva to Natjecanja", async ({as, db, world, healthy}) => {
  const page = await as("guest");
  await page.goto("/");
  await expect(page.getByRole("region", {name: "Lige i turniri"})).toBeVisible();
  await expect(page.getByRole("region", {name: "Tvoja natjecanja"})).toHaveCount(0);
  await expectNoOldParts(page);

  // the seed has tournaments with open sign-ups and leagues the guest isn't in (answer 30): three rows at most; a
  // league's row has no Prijavi and opens its standings (answer 21), a tournament's has Prijavi and opens that tournament
  const next = page.getByRole("region", {name: "Sljedeća natjecanja"});
  await expect(next).toBeVisible();
  const rows = next.getByRole("listitem");
  await expect(rows.first()).toBeVisible();
  // the leagues' nights come in after the tournaments (a read per league), so the rows are read in one go once the
  // page has settled; a league row is there when one of the seed's nights has its time and place (answer 33)
  const leagues = new Map(Object.values(world.leagues).map((l) => [l.name, l.id]));
  const read = () => next.getByRole("list").getByRole("link").evaluateAll((ls) => ls.map((l) => ({name: l.getAttribute("aria-label") ?? "", href: l.getAttribute("href") ?? ""})));
  await page.waitForLoadState("networkidle");
  // three rows at most, also once the leagues' nights are in (answer 33: every night with time and place is a candidate)
  expect(await rows.count()).toBeLessThanOrEqual(3);
  for (const row of await read()) {
    const title = row.name.split(", ")[0];
    if (leagues.has(title)) {
      expect(row.name, title).not.toMatch(/, Prijavi$/);
      expect(row.href, title).toBe(`/league/${leagues.get(title)}/standings`);
    } else {
      expect(row.name, title).toMatch(/, Prijavi$/);
      expect(row.href, title).toMatch(/^\/turniri\/\d+$/);
    }
  }
  await healthy(page);
  const firstTournament = next.getByRole("link", {name: /, Prijavi$/}).first();
  const title = ((await firstTournament.getAttribute("aria-label")) ?? "").split(", ")[0];
  const t = await db.tournament.findFirstOrThrow({where: {tournament_name: title}});
  await firstTournament.click();
  await expect(page).toHaveURL(new RegExp(`/turniri/${t.tournament_id}$`));
  await page.goBack();

  await next.getByRole("link", {name: "Sva"}).click();
  await expect(page).toHaveURL(/\/natjecanja$/);
  await page.goBack();
  await page.getByRole("link", {name: "Trešeta blok"}).click();
  await expect(page).toHaveURL(/\/blok$/);
});

test("a player signed up for tonight's league night, before its first Kolo, has status 2: tonight's card with Potvrda dolaska and no Pozovi društvo, and the next competitions", async ({as, db, world, healthy}) => {
  // a player of a team in the seed's Tu smo league (tonight, Potvrda dolaska open, no Kolo yet) who plays nothing live
  const live = world.tournaments.live.id;
  const player = await db.player.findFirstOrThrow({
    where: {
      ...ONBOARDED,
      teamPlayers: {some: {team: {leagueTeams: {some: {league_id: world.leagues.arrival.id, active: true}}}}},
      NOT: [
        {teamPlayers: {some: {team: {leagueTeams: {some: {league_id: {notIn: [world.leagues.arrival.id]}}}}}}},
        {teamPlayers: {some: {team: {tournamentTeams: {some: {tournament_id: live}}}}}},
      ],
    },
  });
  const page = await as(player.username);
  await page.goto("/");
  const cards = page.getByRole("region", {name: "Tvoja natjecanja"});
  await expect(cards).toBeVisible();
  const tonight = cards.getByRole("region", {name: "Večeras"});
  await expect(tonight).toBeVisible();
  await expect(tonight).toContainText(world.leagues.arrival.name);
  // the league's card on the day (answers 24, 31): Potvrda dolaska takes Pozovi društvo's place
  await expect(tonight.getByRole("region", {name: "Potvrda dolaska"})).toBeVisible();
  await expect(tonight.getByRole("region", {name: "Pozovi društvo"})).toHaveCount(0);
  await expect(page.getByRole("region", {name: "Sljedeća natjecanja"})).toBeVisible();
  await expectNoOldParts(page);
  await healthy(page);

  // the date chip opens Raspored of that league (answer 29)
  await tonight.getByRole("link", {name: /^Raspored, /}).click();
  await expect(page).toHaveURL(new RegExp(`/raspored\\?league=${world.leagues.arrival.id}$`));
});

test("a player with a table being played has status 3: the table on top, then Poredak i kola open on the Kolo played, with Vaše mjesto on the standings", async ({as, db, world, healthy}) => {
  // the seed's player plays tonight in the current league, its table already started
  const page = await as("player");
  const team = await db.team.findUniqueOrThrow({where: {team_id: world.accounts.player.teams[0]}});
  await page.goto("/");
  await expect(page.getByRole("button", {name: /^STOL \d+ .*(Nastavi|Započni) igru$/})).toBeVisible();
  await expect(page.getByRole("region", {name: "Tvoja natjecanja"})).toHaveCount(0);
  await expect(page.getByRole("region", {name: "Sljedeća natjecanja"})).toHaveCount(0);
  await expectNoOldParts(page);

  // package 2b: the league's pills, open on the Kolo being played; the player's table first, with Nastavi igru on it
  const pills = page.getByRole("region", {name: "Liga"}).getByRole("tablist", {name: "Poredak i kola"});
  await expect(pills.getByRole("tab", {name: "Ukupni poredak"})).toBeVisible();
  await expect(pills.getByRole("tab", {name: "Dnevni poredak"})).toBeVisible();
  // the seed's table of the player is in the night's Kolo being played, its first match under way: Nastavi igru
  const table = await db.round.findUniqueOrThrow({where: {id: world.tables.playerTonight.roundId}});
  await expect(pills.getByRole("tab", {selected: true})).toHaveText(`Kolo ${table.round_number}`);
  // the night's many Kola make the strip wider than the screen: the open Kolo's pill is scrolled into it, sideways
  await expect(pills.getByRole("tab", {selected: true})).toBeInViewport({ratio: 1});
  const kolo = page.getByRole("tabpanel", {name: `Kolo ${table.round_number}`});
  const first = kolo.getByRole("listitem").first();
  await expect(first).toContainText(team.team_name);
  await expect(first.getByRole("button", {name: /\. Nastavi igru$/})).toBeVisible();
  // every other table opens its Pregled stola
  const other = kolo.getByRole("link", {name: /Otvori stol$/}).first();
  await expect(other).toHaveAttribute("href", new RegExp(`^/league/${world.leagues.current.id}/daily-standings/table/\\d+$`));
  await healthy(page);

  // the standings, with the player's team on top as Vaše mjesto
  for (const name of ["Ukupni poredak", "Dnevni poredak"]) {
    await pills.getByRole("tab", {name}).click();
    await expect(pills.getByRole("tab", {name})).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("region", {name: "Vaše mjesto"})).toContainText(team.team_name);
    await healthy(page);
  }

  // the player's own table goes on with the game from the panel: its match's board
  await pills.getByRole("tab", {name: `Kolo ${table.round_number}`}).click();
  await first.getByRole("button", {name: /\. Nastavi igru$/}).click();
  await expect(page).toHaveURL(new RegExp(`/ongoing-match/${world.tables.playerTonight.matchId}$`));
});
