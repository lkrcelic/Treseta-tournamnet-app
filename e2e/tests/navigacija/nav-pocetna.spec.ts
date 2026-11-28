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
  expect(await rows.count()).toBeLessThanOrEqual(3);
  const leagueNames = new Set(Object.values(world.leagues).map((l) => l.name));
  for (const link of await next.getByRole("list").getByRole("link").all()) {
    const name = (await link.getAttribute("aria-label")) ?? "";
    const title = name.split(", ")[0];
    if (leagueNames.has(title)) {
      expect(name, title).not.toMatch(/, Prijavi$/);
      const league = Object.values(world.leagues).find((l) => l.name === title)!;
      await expect(link).toHaveAttribute("href", `/league/${league.id}/standings`);
    } else {
      expect(name, title).toMatch(/, Prijavi$/);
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

test("a player with a table being played has status 3: the table on top, no cards and no next competitions", async ({as, healthy}) => {
  // the seed's player plays tonight in the current league, its table already started
  const page = await as("player");
  await page.goto("/");
  await expect(page.getByRole("button", {name: /^STOL \d+ .*(Nastavi|Započni) igru$/})).toBeVisible();
  await expect(page.getByRole("region", {name: "Tvoja natjecanja"})).toHaveCount(0);
  await expect(page.getByRole("region", {name: "Sljedeća natjecanja"})).toHaveCount(0);
  await expectNoOldParts(page);
  await healthy(page);
});
