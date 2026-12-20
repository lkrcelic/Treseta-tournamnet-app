// Trešeta blok in the phone's browser offers to install the app, as Početna does (InstallSheet): the sheet comes up on
// Blok, Nastavi u pregledniku closes it, and the dismissal is remembered for the week, so Blok doesn't offer it again.
import {expect, test} from "../../helpers/fixtures";

test("Blok u pregledniku nudi instalaciju aplikacije kao Početna, a Nastavi u pregledniku je skloni za tjedan", async ({as, healthy}) => {
  const page = await as("guest");
  // Treseta's fixture keeps the sheet away by opening every page as the installed app (navigator.standalone); this page
  // is the phone's browser
  await page.addInitScript(() => Object.defineProperty(navigator, "standalone", {get: () => false, configurable: true}));
  await page.goto("/");
  // nothing snoozed yet, so Početna offers it first: close it there, forget that dismissal, and open Blok from the tab
  // bar (no reload)
  await page.getByRole("dialog").getByRole("button", {name: "Nastavi u pregledniku"}).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.evaluate(() => window.localStorage.removeItem("bela.installDismissed"));
  const tabs = page.getByRole("navigation", {name: "Glavna"});
  await tabs.getByRole("link", {name: /^Blok/}).click();
  await expect(page).toHaveURL(/\/blok$/);

  const sheet = page.getByRole("dialog");
  const stay = sheet.getByRole("button", {name: "Nastavi u pregledniku"});
  await expect(stay).toBeVisible();
  await stay.click();
  await expect(sheet).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.localStorage.getItem("bela.installDismissed"))).not.toBeNull();
  await expect(page.getByRole("heading", {name: "Tvoj trešeta blok"})).toBeVisible();
  await healthy(page);

  // back on Blok after Početna: the dismissal holds past the sheet's opening delay (a fake clock, not real waiting)
  await page.clock.install();
  await tabs.getByRole("link", {name: /^Početna/}).click();
  await expect(page).toHaveURL(/\/$/);
  await tabs.getByRole("link", {name: /^Blok/}).click();
  await expect(page.getByRole("heading", {name: "Tvoj trešeta blok"})).toBeVisible();
  await page.clock.runFor(1000);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
