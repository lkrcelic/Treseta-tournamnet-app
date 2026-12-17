// The player's bottom bar on the phone ("Belatronika — navigacija", REDESIGN_PLAN.md package 1): Početna, Natjecanja,
// Blok and Zajednica, the open one marked, each with the header of the tabs (the title, Rejting and Moj profil; a guest
// has Prijava instead, "1a-gost"). Natjecanja is package 3's list (nav-natjecanja.spec.ts), Blok is a teaser that saves
// nothing (answer 10) and Zajednica only leads to Burza igrača and Rejting, counting nothing (answer 12). An admin's
// phone keeps its own bar; in Prikaz igrača the player's bar is there, with Admin to go back.
import {expect, test} from "../../helpers/fixtures";
import type {Page} from "@playwright/test";

const TABS = ["Početna", "Natjecanja", "Blok", "Zajednica"] as const;
type Tab = (typeof TABS)[number];

const bar = (page: Page) => page.getByRole("navigation", {name: "Glavna"});
// a tab by its name; Natjecanja's is "Natjecanja, igraš uživo" while the player's competition is played (its red dot)
const tab = (page: Page, name: Tab) => bar(page).getByRole("link", {name: new RegExp(`^${name}(, igraš uživo)?$`)});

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

test("igrač prolazi kroz četiri kartice, a svaka otvara svoj zaslon sa zaglavljem kartica", async ({as, healthy}) => {
  const page = await as("player");
  await page.goto("/");
  await expectBar(page, "Početna");
  // Treseta: the brand is "Trešeta Liga" (BRAND, Bela: "Belatronika")
  await expectHeader(page, "Trešeta Liga");
  await healthy(page);

  // Natjecanja: package 3's list of leagues and tournaments, open on Sljedeće
  await tab(page, "Natjecanja").click();
  await expect(page).toHaveURL(/\/natjecanja$/);
  await expectHeader(page, "Natjecanja");
  await expect(page.getByRole("tablist", {name: "Prikaz natjecanja"}).getByRole("tab", {selected: true})).toHaveText("Sljedeće");
  await expectBar(page, "Natjecanja");
  await healthy(page);

  // the teaser: both kinds of partija are shown, neither can be started
  await tab(page, "Blok").click();
  await expect(page).toHaveURL(/\/blok$/);
  await expectHeader(page, "Blok");
  await expect(page.getByRole("heading", {name: "Tvoj trešeta blok"})).toBeVisible();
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
  // a page under a tab has no bar, and its top row has Back (to the tab it came from), its title and Home (package 1b)
  await page.getByRole("navigation", {name: "Zajednica"}).getByRole("link", {name: /^Rejting/}).click();
  await expect(page).toHaveURL(/\/ratings$/);
  await expect(bar(page)).toHaveCount(0);
  await expect(page.getByRole("heading", {name: "Rejting", level: 1})).toBeVisible();
  await expect(page.getByRole("button", {name: "Početna"})).toBeVisible();
  await page.getByRole("button", {name: "Natrag"}).click();
  await expect(page).toHaveURL(/\/zajednica$/);
  await expectBar(page, "Zajednica");

  await page.getByRole("link", {name: "Otvori Burzu"}).click();
  await expect(page).toHaveURL(/\/burza$/);
  await expect(bar(page)).toHaveCount(0);
  // Burza's Objavi is the page's action at the bottom: the whole width, under the list (no longer floating over it)
  const publish = page.getByRole("button", {name: "Objavi", exact: true});
  await expect(publish).toBeVisible();
  const box = (await publish.boundingBox())!;
  const list = (await page.getByRole("tabpanel", {name: "Sve"}).boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(390 - 40 - 2);
  expect(box.y + box.height).toBeGreaterThan(844 - 120);
  expect(list.y + list.height).toBeLessThanOrEqual(box.y);
  // its Natrag goes back to Zajednica, where it was opened from
  await page.getByRole("button", {name: "Natrag"}).click();
  await expect(page).toHaveURL(/\/zajednica$/);

  await page.goto("/zajednica");
  await page.getByRole("button", {name: "Objavi oglas"}).click();
  await page.getByRole("dialog", {name: "Što objavljuješ?"}).getByRole("button", {name: /^Dostupan sam/}).click();
  await expect(page).toHaveURL(/\/burza\/novi\/dostupan$/);

  await page.goto("/natjecanja");
  await tab(page, "Početna").click();
  await expect(page).toHaveURL(/\/$/);
  await expectBar(page, "Početna");
});

test("stranica otvorena poveznicom ima Natrag, svoj naslov i Početnu; kad nema kamo natrag, Natrag vodi na nadređenu stranicu", async ({as, healthy}) => {
  const page = await as("player");
  const parents = [
    ["/ratings", "Rejting", /\/$/],
    ["/raspored", "Raspored", /\/$/],
    ["/turniri", "Turniri", /\/$/],
    ["/turniri/zavrseni", "Završeni turniri", /\/turniri$/],
    ["/burza/moji", "Moji oglasi", /\/burza$/],
  ] as const;
  for (const [path, title, parent] of parents) {
    await page.goto(path);
    await expect(page.getByRole("heading", {name: title, level: 1})).toBeVisible();
    await expect(page.getByRole("button", {name: "Početna"})).toBeVisible();
    await healthy(page);
    await page.getByRole("button", {name: "Natrag"}).click();
    await expect(page, path).toHaveURL(parent);
  }
  // and Početna goes home from a page whose way back is its own (Moji oglasi → Burza igrača)
  await page.goto("/burza/moji");
  await page.getByRole("button", {name: "Početna"}).click();
  await expect(page).toHaveURL(/\/$/);
  await expectBar(page, "Početna");
});

test("svaka stranica ispod kartica ima Natrag, svoj naslov i Početnu u jednom redu gore (paket 1b)", async ({as, world, healthy}) => {
  const page = await as("player");
  const me = world.accounts.player;
  const tournament = Object.values(world.tournaments)[0];
  const ad = Object.values(world.ads).find((a) => a.open)!;
  const pages = [
    "/league/current/standings",
    "/league/current/daily-standings",
    "/profile",
    "/raspored",
    "/ratings",
    `/ratings/${me.id}`,
    `/players/${me.id}`,
    `/teams/${me.teams[0]}`,
    "/burza",
    "/burza/moji",
    `/burza/${ad.id}`,
    "/burza/novi/dostupan",
    "/turniri",
    "/turniri/uzivo",
    "/turniri/nadolazeci",
    "/turniri/zavrseni",
    `/turniri/${tournament.id}`,
    `/turniri/${tournament.id}/ekipe`,
    `/turniri/${tournament.id}/poredak`,
  ];
  for (const path of pages) {
    await page.goto(path);
    const header = page.locator("header").filter({has: page.getByRole("button", {name: "Natrag"})});
    await expect(header, path).toHaveCount(1);
    // its own title: the bar's, or the page's heading under a bar that only names the page (Dnevni poredak's date)
    await expect(page.getByRole("heading", {level: 1}).first(), path).toHaveText(/\S/);
    await expect(header.getByRole("button", {name: "Početna"}), path).toBeVisible();
    await expect(bar(page), path).toHaveCount(0);
    await healthy(page);
  }
});

test("gost ima istu traku i Prijavu u zaglavlju, svaka kartica se otvara bez prijave i ništa ne traži Rejting", async ({as, healthy}) => {
  const page = await as("guest");
  // nothing of a guest's tabs asks for what needs a login (Rejting: a 401 and a session check each time)
  const ratings: string[] = [];
  page.on("request", (r) => {
    if (new URL(r.url()).pathname.startsWith("/api/ratings")) ratings.push(r.url());
  });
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

  expect(ratings, "a guest's tabs ask for no rating").toEqual([]);

  await page.getByRole("link", {name: "Prijava"}).click();
  await expect(page).toHaveURL(/\/login$/);
});

test("adminov mobitel zadržava svoju traku; Prikaz igrača ima traku igrača, a Admin vraća s bilo koje kartice", async ({as, healthy}) => {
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
