// C8 · Burza after tonight's league night is played out (#75, DECISIONS 104/115): every Kolo played and every table
// closed ends the night for Burza before 08:00 does. Trebam zamjenu and Raspored's Nađi zamjenu offer only the next
// night, the server refuses a new ad for tonight, and tonight's open ad leaves Burza and moves to Prošli as Istekao.
// The scenario (leagues.playedOut, accounts.playedOut, ads.substitutePlayedOut) is only read: the refused ad is never
// written, so --repeat-each meets the same world.
import {expect, test} from "../../helpers/c8";
import {addDays, nightLabel} from "../../helpers/c8";

test("Trebam zamjenu i Nađi zamjenu nakon odigrane večeri nude tek sljedeću večer, a večerašnji oglas prelazi u Prošli", async ({
  as,
  api,
  db,
  world,
  healthy,
}) => {
  const league = world.leagues.playedOut;
  const tonight = league.tonight!;
  const nextWeek = addDays(tonight, 7);
  const ad = world.ads.substitutePlayedOut;
  const who = world.accounts.playedOut;
  const page = await as(who.username);

  // Trebam zamjenu: tonight is gone, next week is the first night and picked
  await page.goto(`/burza/novi/zamjena?league=${league.id}`);
  await expect(page.getByRole("radio", {name: league.name})).toBeChecked();
  const nights = page.getByRole("radiogroup", {name: "Večer"}).getByRole("radio");
  await expect(nights).toHaveCount(1);
  await expect(nights.first()).toHaveAccessibleName(nightLabel(nextWeek));
  await expect(nights.first()).toBeChecked();
  await healthy(page);

  // the server says so too, for a form that was opened before the last table closed
  const mate = await db.teamPlayer.findFirstOrThrow({where: {team_id: world.teams.playedOut.id, player_id: {not: who.id}, player: {active: true}}});
  const res = await (await api(who.username)).post("/api/burza", {
    data: {kind: "SUBSTITUTE", league_id: league.id, team_id: world.teams.playedOut.id, night: tonight, with_player_id: mate.player_id, phone: "091 234 5678"},
  });
  expect(res.status()).toBe(400);
  expect(((await res.json()) as {error: string}).error).toBe("Ta večer je već odigrana.");

  // Raspored: Nađi zamjenu asks for next week
  await page.goto(`/raspored?league=${league.id}`);
  await expect(page.getByRole("link", {name: "Nađi zamjenu"})).toHaveAttribute("href", `/burza/novi/zamjena?league=${league.id}&night=${nextWeek}`);

  // tonight's open ad is no longer in Burza
  await page.goto("/burza?tab=zamjene");
  await expect(page.getByRole("tab", {name: "Zamjene"})).toHaveAttribute("aria-selected", "true");
  // the list is loaded with every other open substitute ad of the world, and this one isn't among them
  const open = Object.values(world.ads).filter((a) => a.kind === "SUBSTITUTE" && a.open);
  const listed = page.getByRole("tabpanel", {name: "Zamjene"}).getByRole("link");
  await expect(listed).toHaveCount(open.length);
  const shown = await listed.evaluateAll((links) => links.map((l) => l.getAttribute("href")));
  expect(shown).not.toContain(`/burza/${ad.id}`);

  // Moji oglasi: not active any more, under Prošli as Istekao
  await page.goto("/burza/moji");
  await expect(page.getByRole("tab", {name: "Aktivni · 0"})).toBeVisible();
  await page.getByRole("tab", {name: "Prošli · 1"}).click();
  const card = page.getByRole("tabpanel", {name: "Prošli · 1"}).getByRole("article");
  await expect(card).toHaveCount(1);
  await expect(card).toHaveAccessibleName(`Ekipa ${world.teams.playedOut.name} traži zamjenu`);
  await expect(card.getByText("Istekao", {exact: true})).toBeVisible();
  await healthy(page);
});
