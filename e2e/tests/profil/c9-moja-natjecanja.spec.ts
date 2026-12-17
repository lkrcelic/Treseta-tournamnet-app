// C9 · Moj profil's Moja natjecanja on the phone: the finished tournaments and league nights the player's team played,
// with its place, newest first, as Natjecanja's Završeno draws them.
// Expected values: the section shows the last five, and "Prikaži sve (N)" under it opens the rest in place (the user,
// 17.12.: "zadnjih 5"; CHANGELOG 17.12.). The seeded `player` has played only this season's first five nights, so the
// test takes a player whose team played last season too (Jesen 25/26) and this one: many more than five. Read only:
// nothing is changed.
import {ONBOARDED} from "../../helpers/db";
import {expect, test} from "../../helpers/fixtures";

test("Moja natjecanja: zadnjih 5 po redu od najnovijeg, a Prikaži sve otvara ostala na istom mjestu i nestaje", async ({as, db, world, healthy}) => {
  // the first by id, so every run picks the same
  const {username} = await db.player.findFirstOrThrow({
    where: {
      ...ONBOARDED,
      player_role: "PLAYER",
      deleted_at: null,
      AND: [world.leagues.past1.id, world.leagues.current.id].map((league_id) => ({teamPlayers: {some: {team: {leagueTeams: {some: {league_id}}}}}})),
    },
    orderBy: {id: "asc"},
    select: {username: true},
  });
  const page = await as(username);
  await page.goto("/profile");
  const section = page.getByRole("region", {name: "Moja natjecanja"});
  const rows = section.getByRole("listitem");
  const more = section.getByRole("button", {name: /^Prikaži sve \(\d+\)$/});

  await expect(more).toBeVisible();
  await expect(rows).toHaveCount(5);
  const all = Number((await more.textContent())!.match(/\((\d+)\)/)![1]);
  expect(all).toBeGreaterThan(5);
  // every row says the team's place
  for (const row of await rows.all()) await expect(row.getByRole("link")).toHaveAccessibleName(/Vaše mjesto: \d+\./);
  const firstFive = await rows.getByRole("link").evaluateAll((links) => links.map((l) => l.getAttribute("aria-label")));
  await healthy(page);

  await more.click();
  await expect(rows).toHaveCount(all);
  await expect(more).toBeHidden();
  // the five stay on top, in the same order: the rest come after them, older
  expect((await rows.getByRole("link").evaluateAll((links) => links.map((l) => l.getAttribute("aria-label")))).slice(0, 5)).toEqual(firstFive);
  await healthy(page);
});
