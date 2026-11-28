// The player's bottom bar on the phone ("Belatronika — navigacija", REDESIGN_PLAN.md package 1): Početna, Natjecanja,
// Blok and Zajednica, the open one marked, each with the header of the tabs (the title, Rejting and Moj profil; a guest
// has Prijava instead, "1a-gost"). Until their packages, Natjecanja holds the tournaments, Blok is a teaser that saves
// nothing (answer 10) and Zajednica only leads to Burza igrača and Rejting, counting nothing (answer 12). An admin's
// phone keeps its own bar; in Prikaz igrača the player's bar is there, with Admin to go back.
import {expect, test} from "../../helpers/fixtures";
import type {Page} from "@playwright/test";

const TABS = ["Početna", "Natjecanja", "Blok", "Zajednica"] as const;
type Tab = (typeof TABS)[number];

const bar = (page: Page) => page.getByRole("navigation", {name: "Glavna"});
const tab = (page: Page, name: Tab) => bar(page).getByRole("link", {name, exact: true});

// the bar has the four tabs in order and marks only `open` as the page shown
async function expectBar(page: Page, open: Tab) {
  await expect(bar(page).getByRole("link")).toHaveText([...TABS]);
  for (const name of TABS) {
    if (name === open) await expect(tab(page, name)).toHaveAttribute("aria-current", "page");
    else await expect(tab(page, name)).not.toHaveAttribute("aria-current");
  }
}

// a player's header of the tabs: the title, the rating chip (opens Rejting) and Moj profil
async function expectHeader(page: Page, title: string) {
  // the header sits inside the page's main, so it isn't a banner landmark: the names are unique on these screens
  await expect(page.getByRole("heading", {name: title, level: 1})).toBeVisible();
  await expect(page.getByRole("link", {name: /^Rejting \d+$/})).toBeVisible();
  await expect(page.getByRole("button", {name: "Moj profil"})).toBeVisible();
}

test("a player goes through the four tabs, each opening its screen with the tabs' header", async ({as, healthy}) => {
  const page = await as("player");
  await page.goto("/");
  await expectBar(page, "Početna");
  // Treseta: the brand is "Trešeta Liga" (BRAND, Bela: "Belatronika")
  await expectHeader(page, "Trešeta Liga");
  await healthy(page);

  // until package 3 Natjecanja holds the tournaments, as Početna · Turniri does
  await tab(page, "Natjecanja").click();
  await expect(page).toHaveURL(/\/natjecanja$/);
  await expectHeader(page, "Natjecanja");
  await expect(page.getByRole("link", {name: /^Završeni turniri/})).toBeVisible();
  await expectBar(page, "Natjecanja");
  await healthy(page);

  // the teaser: both kinds of partija are shown, neither can be started
  await tab(page, "Blok").click();
  await expect(page).toHaveURL(/\/blok$/);
  await expectHeader(page, "Blok");
  await expect(page.getByRole("heading", {name: "Tvoj bela blok"})).toBeVisible();
  await expect(page.getByText("Stiže uskoro")).toBeVisible();
  for (const kind of ["Mi protiv Vi", "S ekipama iz aplikacije"]) {
    const choice = page.getByRole("group", {name: kind});
    await expect(choice).toHaveAttribute("aria-disabled", "true");
    await expect(choice.getByRole("link")).toHaveCount(0);
    await expect(choice.getByRole("button")).toHaveCount(0);
  }
  await expectBar(page, "Blok");
  await healthy(page);

  await tab(page, "Zajednica").click();
  await expect(page).toHaveURL(/\/zajednica$/);
  await expectHeader(page, "Zajednica");
  await expectBar(page, "Zajednica");
  // nothing is counted, neither on the Burza card nor on the tab
  await expect(page.getByRole("region", {name: "Burza igrača"})).not.toHaveText(/\d/);
  await expect(tab(page, "Zajednica")).toHaveText("Zajednica");
  await healthy(page);
  await page.getByRole("navigation", {name: "Zajednica"}).getByRole("link", {name: /^Rejting/}).click();
  await expect(page).toHaveURL(/\/ratings$/);
  // a page under a tab has no bar
  await expect(bar(page)).toHaveCount(0);

  await page.goto("/zajednica");
  await page.getByRole("link", {name: "Otvori Burzu"}).click();
  await expect(page).toHaveURL(/\/burza$/);
  await expect(bar(page)).toHaveCount(0);

  await page.goto("/zajednica");
  await page.getByRole("button", {name: "Objavi oglas"}).click();
  await page.getByRole("dialog", {name: "Što objavljuješ?"}).getByRole("button", {name: /^Dostupan sam/}).click();
  await expect(page).toHaveURL(/\/burza\/novi\/dostupan$/);

  await page.goto("/natjecanja");
  await tab(page, "Početna").click();
  await expect(page).toHaveURL(/\/$/);
  await expectBar(page, "Početna");
});

test("a guest has the same bar and Prijava in the header, and every tab opens without a login", async ({as, healthy}) => {
  const page = await as("guest");
  await page.goto("/");
  await expectBar(page, "Početna");
  await expect(page.getByRole("link", {name: "Prijava"})).toBeVisible();
  await expect(page.getByRole("button", {name: "Moj profil"})).toHaveCount(0);

  for (const [name, path] of [["Natjecanja", /\/natjecanja$/], ["Blok", /\/blok$/], ["Zajednica", /\/zajednica$/]] as const) {
    await tab(page, name).click();
    await expect(page).toHaveURL(path);
    await expectBar(page, name);
    await expect(page.getByRole("heading", {name, level: 1})).toBeVisible();
    await expect(page.getByRole("link", {name: "Prijava"})).toBeVisible();
    await expect(page.getByRole("button", {name: "Moj profil"})).toHaveCount(0);
    await healthy(page);
  }
  // Rejting is a player's: a guest's Zajednica has only Burza igrača
  await expect(page.getByRole("link", {name: /^Rejting/})).toHaveCount(0);
  await expect(page.getByRole("link", {name: "Otvori Burzu"})).toBeVisible();

  await page.getByRole("link", {name: "Prijava"}).click();
  await expect(page).toHaveURL(/\/login$/);
});

test("an admin's phone keeps its own bar; Prikaz igrača has the player's bar, and Admin goes back from every tab", async ({as, healthy}) => {
  const page = await as("admin");
  await page.goto("/");
  await expect(page.getByRole("navigation", {name: "Admin"})).toBeVisible();
  await expect(bar(page)).toHaveCount(0);

  for (const name of ["Natjecanja", "Blok", "Zajednica"] as const) {
    await page.getByRole("button", {name: "Prikaz igrača"}).click();
    await expectBar(page, "Početna");
    await expect(page.getByRole("navigation", {name: "Admin"})).toHaveCount(0);

    await tab(page, name).click();
    await expectBar(page, name);
    await healthy(page);
    await page.getByRole("button", {name: "Admin"}).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("navigation", {name: "Admin"})).toBeVisible();
    await expect(bar(page)).toHaveCount(0);
  }
});
