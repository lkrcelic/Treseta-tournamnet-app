// C6 · Prijava and Odjava on the computer: the same form beside Treseta's name, without the phone's install sheet,
// and Odjava in the menu's user card (the phone has it on Moj profil, Bela's DECISIONS #36).
import {PASSWORD} from "../../helpers/fixtures";
import {BRAND_NAME, expect, logIn, openLogin, test, whoIsLoggedIn} from "../../helpers/c6";

test("on the computer, logging in opens Početna with the player in the menu, and the menu's Odjava ends the session", async ({as, world, healthy}) => {
  const {username} = world.accounts.noTeam;
  const page = await as("guest");
  await openLogin(page);
  // the brand half beside the form
  await expect(page.getByText(BRAND_NAME, {exact: true})).toBeVisible();
  // Google is offered above the form; only looked at
  const google = page.getByRole("button", {name: "Prijava s Googleom"});
  await expect(google).toBeEnabled();
  expect((await google.boundingBox())!.y).toBeLessThan((await page.getByLabel("Korisničko ime ili Email").boundingBox())!.y);
  expect((await logIn(page, username, PASSWORD)).status()).toBe(200);
  await expect(page).toHaveURL(/\/$/);
  expect(await whoIsLoggedIn(page)).toBe(username);

  await page.getByRole("button", {name: "Izbornik"}).click();
  await expect(page.getByText(username, {exact: true})).toBeVisible();
  await healthy(page);
  await page.getByRole("button", {name: "Odjava"}).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", {name: "Prijava", exact: true})).toBeVisible();
  expect(await whoIsLoggedIn(page)).toBeNull();

  // Moj profil needs a login, and Prijava keeps the way back to it
  await page.goto("/profile");
  await expect(page).toHaveURL(/\/login\?next=%2Fprofile$/);
  await expect(page.getByRole("heading", {name: "Prijava", exact: true})).toBeVisible();
  await healthy(page);
});

// Treseta's own (BELA_SYNC.md · Gost i poziv with the league public): the guest's menu on the computer opens Ukupni
// poredak and shows Dnevni poredak, Rejting and Raspored locked; a locked item opens "Sjedni za stol.", back to that page.
test("a guest's menu on the computer opens Ukupni poredak and keeps the other league pages locked behind Sjedni za stol.", async ({as, healthy}) => {
  const page = await as("guest");
  await page.goto("/turniri");
  await page.getByRole("button", {name: "Izbornik"}).click();
  for (const locked of ["Dnevni poredak", "Rejting", "Raspored"]) {
    await expect(page.getByRole("button", {name: `${locked} (samo s računom)`})).toBeVisible();
  }
  await page.getByRole("button", {name: "Raspored (samo s računom)"}).click();
  const sheet = page.getByRole("dialog", {name: "Sjedni za stol."});
  await expect(sheet.getByRole("link", {name: "Prijavi se"})).toHaveAttribute("href", "/login?next=%2Fraspored");
  await sheet.getByRole("link", {name: "Prijavi se"}).click();
  await expect(page).toHaveURL(/\/login\?next=%2Fraspored$/);

  await page.goto("/turniri");
  await page.getByRole("button", {name: "Izbornik"}).click();
  await page.getByRole("link", {name: "Ukupni poredak"}).click();
  await expect(page).toHaveURL(/\/league\/(\d+|current)\/standings$/);
  await expect(page.getByRole("table", {name: /Ukupni poredak/})).toBeVisible();
  await healthy(page);
});

// Treseta's own (BELA_SYNC.md · Gost i poziv with the league public): the computer's guest Početna (GuestHome; a guest's
// phone has the redesign's Početna) has Turniri · Liga, and its Liga opens Ukupni poredak, the league's season table
// that Treseta keeps public, and shows Raspored, Dnevni poredak and Rejting locked behind "Sjedni za stol."
test("a guest's Liga on the computer's Početna opens Ukupni poredak and keeps the other league pages locked behind Sjedni za stol.", async ({as, healthy}) => {
  const page = await as("guest");
  await page.goto("/");
  await page.getByRole("tablist", {name: "Početna"}).getByRole("tab", {name: /Liga/}).click();
  const tiles = page.getByRole("main").getByRole("navigation", {name: "Izbornik"});
  for (const locked of ["Raspored", "Dnevni poredak", "Rejting"]) {
    await expect(tiles.getByRole("button", {name: `${locked} (samo s računom)`})).toBeVisible();
  }
  await tiles.getByRole("button", {name: "Rejting (samo s računom)"}).click();
  const sheet = page.getByRole("dialog", {name: "Sjedni za stol."});
  await expect(sheet).toContainText("Ovo vide samo igrači s računom.");
  await expect(sheet.getByRole("link", {name: "Prijavi se"})).toHaveAttribute("href", "/login?next=%2Fratings");
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);

  await tiles.getByRole("link", {name: "Ukupni poredak"}).click();
  await expect(page).toHaveURL(/\/league\/(\d+|current)\/standings$/);
  await expect(page.getByRole("table", {name: /Ukupni poredak/})).toBeVisible();
  await healthy(page);
});

