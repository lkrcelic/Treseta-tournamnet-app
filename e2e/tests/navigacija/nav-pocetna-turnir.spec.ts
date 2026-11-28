// Početna's tournament card in status 2 (REDESIGN_PLAN.md answer 32, DECISIONS 109): the player's team with
// Prijavljeni, Pozovi društvo before the day (Podijeli turnir, Kopiraj poveznicu, a tap there stays on Početna), and the
// whole card opening the tournament; on the tournament's day Potvrda dolaska is there instead of Pozovi društvo.
// Each test makes its own tournament (removed after it) for a team in no league, so nothing else is live for it.
import {expect} from "@playwright/test";
import type {Db} from "../../helpers/db";
import {addTeams, day, pickTeams, test, type Entry} from "../../helpers/c3";

// a free team with a phone whose players are in no league: their Početna has only this tournament's card to show
async function teamInNoLeague(db: Db): Promise<Entry> {
  const leagueTeams = new Set((await db.leagueTeam.findMany({select: {team_id: true}})).map((t) => t.team_id));
  const free = await pickTeams(db, 40, {phones: 40}).catch(() => pickTeams(db, 10, {phones: 10}));
  const team = free.find((t) => !leagueTeams.has(t.id));
  expect(team, "a free team in no league").toBeDefined();
  return team!;
}

test("a tournament ahead: Prijavljeni with the team, Pozovi društvo copies its link without leaving Početna, and the card opens it", async ({as, db, admin, tournaments, healthy}) => {
  const team = await teamInNoLeague(db);
  const t = await tournaments.make({name: "Kup na Početnoj", date: day(5)});
  await addTeams(admin, t.id, [team]);

  const page = await as(team.phone!);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  const card = page.getByRole("region", {name: "Tvoja natjecanja"}).getByRole("region", {name: t.name});
  await expect(card).toBeVisible();
  await expect(card).toContainText("Prijavljeni");
  await expect(card).toContainText(team.name);
  await expect(card.getByRole("link", {name: `Sljedeći turnir: ${t.name}`})).toHaveAttribute("href", `/turniri/${t.id}`);
  await healthy(page);

  const invite = card.getByRole("region", {name: "Pozovi društvo"});
  await expect(invite.getByRole("button", {name: "Podijeli turnir"})).toBeVisible();
  await invite.getByRole("button", {name: "Kopiraj poveznicu"}).click();
  await expect(invite.getByRole("status")).toHaveText("Poveznica je kopirana.");
  await expect(page).toHaveURL(/\/$/);
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(new URL(`/turniri/${t.id}`, page.url()).href);

  // a tap anywhere else on the card opens the tournament too
  await card.getByText("Prijavljeni", {exact: false}).click();
  await expect(page).toHaveURL(new RegExp(`/turniri/${t.id}$`));
});

test("on the tournament's day its card has Potvrda dolaska and no Pozovi društvo", async ({as, db, admin, tournaments, healthy}) => {
  const team = await teamInNoLeague(db);
  const t = await tournaments.make({name: "Kup danas na Početnoj", date: day()});
  await addTeams(admin, t.id, [team]);

  const page = await as(team.phone!);
  await page.goto("/");
  const card = page.getByRole("region", {name: "Tvoja natjecanja"}).getByRole("region", {name: t.name});
  await expect(card).toBeVisible();
  // before its window opens (23:58) the card says when Potvrda dolaska opens
  await expect(card.getByText("Potvrda dolaska", {exact: true})).toBeVisible();
  await expect(card.getByRole("region", {name: "Pozovi društvo"})).toHaveCount(0);
  await healthy(page);
});
