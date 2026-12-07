// C7 · the organizer and the admin's own pages, on the computer: the menu's Admin part holds Turniri, Ekipe and Igrači
// and nothing of the league's or Sponzori (DECISIONS #86: "an organizer's menu holds Turniri, Ekipe, Igrači and nothing
// of the league's"), and the league's pages opened by their address refuse the organizer, as Sponzori does by sending
// them to Početna. The routes behind them answer 403 (c7-admin-stranice.spec.ts).
import type {Route} from "@playwright/test";
import {expect, test} from "../../helpers/c7";

test("the organizer's menu on the computer holds Turniri, Ekipe and Igrači of the admin's items", async ({as, healthy}) => {
  const page = await as("organizer");
  await page.goto("/");
  await page.getByRole("button", {name: "Izbornik"}).click();
  const menu = page.getByRole("navigation", {name: "Glavni izbornik"});
  await expect(menu.getByRole("link", {name: "Turniri"}).last()).toHaveAttribute("href", "/turniri/upravljanje");
  await expect(menu.getByRole("link", {name: "Ekipe", exact: true})).toHaveAttribute("href", "/teams");
  await expect(menu.getByRole("link", {name: "Igrači", exact: true})).toHaveAttribute("href", "/players");
  for (const item of ["Upravljanje ligom", "Nova liga", "Sponzori"]) await expect(menu.getByRole("link", {name: item})).toHaveCount(0);
  await healthy(page);
});

test("Sponzori by its address sends the organizer to Početna", async ({as}) => {
  const page = await as("organizer");
  await page.goto("/sponzori");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", {name: /^Dobrodošao, /, level: 1})).toBeVisible();
});

test("when the window changes while Sponzori sends the organizer to Početna, the browser skips the transition and the page stays healthy", async ({as, healthy}) => {
  // The browser skips a view transition (_lib/viewTransitions.tsx) when the window changes size during it: the page
  // changes all the same, without the animation. The skipped transition's ready promise rejects, and Chrome reported
  // it as an uncaught page error ("Transition was aborted because of invalid state"); the phone test of this redirect
  // failed now and then on it, the emulator changing the window's size as the page loads
  const page = await as("organizer");
  // Početna stays on its way, so the redirect's transition ("back") is still running when the window changes
  const held: Route[] = [];
  let holding = true;
  await page.route(/\/\?_rsc=/, (route) => (holding ? void held.push(route) : route.continue()));
  // <html data-updating>: the browser has taken its picture of the old page (and the window's size) and calls the
  // transition's update. The transition is kept to ask afterwards whether it was skipped; nothing here handles its
  // ready before the health check, so only the app's own handling keeps the page healthy
  await page.addInitScript(() => {
    const d = document as Document & {startViewTransition?: (update: () => Promise<void>) => unknown};
    const start = d.startViewTransition?.bind(d);
    if (!start) return;
    d.startViewTransition = (update) => {
      const transition = start(() => ((document.documentElement.dataset.updating = ""), update()));
      (window as unknown as {lastTransition: unknown}).lastTransition = transition;
      return transition;
    };
  });
  await page.goto("/sponzori");
  // at once, well within the 1.5 s the transition waits for Početna before it goes on without it
  await page.waitForFunction(() => document.documentElement.dataset.updating === "", null, {polling: 10});
  await page.setViewportSize({width: 1280, height: 800});
  holding = false;
  for (const route of held) await route.continue();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", {name: /^Dobrodošao, /, level: 1})).toBeVisible();
  await expect(page.locator("html")).not.toHaveAttribute("data-nav");
  await healthy(page);
  // and the browser did skip it: the test still makes the case it was written for
  const skipped = await page.evaluate(() =>
    (window as unknown as {lastTransition: {ready: Promise<void>}}).lastTransition.ready.then(() => false, () => true),
  );
  expect(skipped, "the browser skipped the redirect's transition").toBe(true);
});

test("Upravljanje ligom by its address sends the organizer to Početna on the computer", async ({as, world}) => {
  // issue #87: it used to render the league's management for an organizer (tabs Novo kolo, Ekipe, Kola, Datumi with
  // Dodaj večer and Obriši večer, Podaci with Spremi promjene, Sponzori); now it sends them to Početna, as Sponzori does
  const page = await as("organizer");
  await page.goto(`/league/${world.leagues.current.id}/manage`);
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", {name: /^Dobrodošao, /, level: 1})).toBeVisible();
  await expect(page.getByRole("heading", {name: "Upravljanje ligom", level: 1})).toHaveCount(0);
  await expect(page.getByRole("tablist", {name: "Prikaz"})).toHaveCount(0);
});

test("Nova liga by its address sends the organizer to Početna on the computer", async ({as}) => {
  // issue #87: it used to render the whole Nova liga form for an organizer, with Kreiraj ligu (the route answers 403)
  const page = await as("organizer");
  await page.goto("/league/new");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", {name: /^Dobrodošao, /, level: 1})).toBeVisible();
  await expect(page.getByRole("heading", {name: "Nova liga", level: 1})).toHaveCount(0);
  await expect(page.getByRole("button", {name: "Kreiraj ligu"})).toHaveCount(0);
});
