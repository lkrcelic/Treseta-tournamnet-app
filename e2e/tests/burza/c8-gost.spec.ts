// C8 · Burza igrača for a guest (nobody logged in). The list and each ad are public (Bela's DECISIONS #29), the numbers
// aren't (Bela #11, Bela's DECISIONS #90, 3eb80df): GET /api/burza and an ad's page give a guest no phone number, and the
// ad's page offers "Prijavi se da vidiš broj", which opens "Sjedni za stol." (Gost i poziv) and comes back to the ad,
// number and all, after logging in. Publishing needs a login: a form opened by a guest goes to Prijava and back (?next=).
// Bela's spec: e2e/tests/burza/c8-gost.spec.ts (ba24386).
import {expect, test} from "../../helpers/fixtures";
import {PASSWORD} from "../../helpers/fixtures";

type Post = {id: number; phone: string | null; phone_hidden: boolean};

test("a guest reads every open ad of the public Burza, has no Moji oglasi, and is sent to Prijava to publish", async ({as, world, healthy}) => {
  const open = Object.values(world.ads)
    .filter((a) => a.open)
    .map((a) => `/burza/${a.id}`)
    .sort();
  const page = await as("guest");
  await page.goto("/burza");
  const list = page.getByRole("tabpanel", {name: "Sve"}).getByRole("link");
  await expect(list).toHaveCount(open.length);
  expect((await list.evaluateAll((links) => links.map((l) => l.getAttribute("href")))).sort()).toEqual(open);
  await expect(page.getByRole("link", {name: /^Moji oglasi/})).toHaveCount(0);
  await healthy(page);

  await page.getByRole("button", {name: "Objavi", exact: true}).click();
  await page.getByRole("dialog", {name: "Što objavljuješ?"}).getByRole("button", {name: /^Dostupan sam/}).click();
  await expect(page).toHaveURL(/\/login\?next=%2Fburza%2Fnovi%2Fdostupan$/);
  await expect(page.getByRole("heading", {name: "Prijava"})).toBeVisible();
});

test("a guest sent to Prijava from Objavi comes back to the form once logged in", async ({as, world}) => {
  // Bela #79: logging in within 30 s of the redirect used to leave the player on Prijava with Prijavi se spinning (Next's
  // client router cache held the middleware's redirect); login/page.tsx now loads `next` in full (replaceWithLoad)
  const page = await as("guest");
  await page.goto("/burza");
  await page.getByRole("button", {name: "Objavi", exact: true}).click();
  await page.getByRole("dialog", {name: "Što objavljuješ?"}).getByRole("button", {name: /^Dostupan sam/}).click();
  await expect(page).toHaveURL(/\/login\?next=%2Fburza%2Fnovi%2Fdostupan$/);

  await page.getByLabel("Korisničko ime ili Email").fill(world.accounts.player.username);
  await page.getByLabel("Lozinka", {exact: true}).fill(PASSWORD);
  await page.getByRole("button", {name: "Prijavi se", exact: true}).click();
  await expect(page).toHaveURL(/\/burza\/novi\/dostupan$/);
  await expect(page.getByRole("heading", {name: "Dostupan sam", level: 1})).toBeVisible();
});

test("a guest gets no phone number, and logging in from an ad brings its number back to the ad (Bela #11)", async ({as, api, db, world, healthy}) => {
  // the seeded availability ad with a number of its own
  const ad = world.ads.availablePartner;
  const row = await db.marketPost.findUniqueOrThrow({where: {id: ad.id}, include: {player: true}});
  const number = row.phone!;
  expect(number).toMatch(/^\+385 /);

  // the API: every open ad, none with its number, each saying a login shows it
  const guest = await api("guest");
  const res = await guest.get("/api/burza");
  expect(res.status()).toBe(200);
  const {posts} = (await res.json()) as {posts: Post[]};
  expect(posts.map((p) => p.id).sort((a, b) => a - b)).toEqual(
    Object.values(world.ads)
      .filter((a) => a.open)
      .map((a) => a.id)
      .sort((a, b) => a - b)
  );
  expect(posts.filter((p) => p.phone != null)).toEqual([]);
  expect(posts.every((p) => p.phone_hidden)).toBe(true);
  const one = (await (await guest.get(`/api/burza/${ad.id}`)).json()) as Post;
  expect([one.phone, one.phone_hidden]).toEqual([null, true]);

  // the ad's page: everything but the number
  const page = await as("guest");
  await page.goto(`/burza/${ad.id}`);
  await expect(page.getByRole("region", {name: "Oglas"}).getByRole("heading", {name: `${row.player.first_name} ${row.player.last_name}`})).toBeVisible();
  await expect(page.getByText("Broj vide igrači s računom.", {exact: true})).toBeVisible();
  await expect(page.getByText(number)).toHaveCount(0);
  await expect(page.getByRole("link", {name: "Nazovi"})).toHaveCount(0);
  await healthy(page);

  // "Sjedni za stol.", then Prijava with the way back to the ad
  await page.getByRole("button", {name: "Prijavi se da vidiš broj"}).click();
  const sheet = page.getByRole("dialog", {name: "Sjedni za stol."});
  await sheet.getByRole("link", {name: "Prijavi se"}).click();
  await expect(page).toHaveURL(new RegExp(`/login\\?next=%2Fburza%2F${ad.id}$`));
  await page.getByLabel("Korisničko ime ili Email").fill(world.accounts.player.username);
  await page.getByLabel("Lozinka", {exact: true}).fill(PASSWORD);
  await page.getByRole("button", {name: "Prijavi se", exact: true}).click();

  await expect(page).toHaveURL(new RegExp(`/burza/${ad.id}$`));
  await expect(page.getByText(number, {exact: true})).toBeVisible();
  await expect(page.getByRole("link", {name: "Nazovi"})).toHaveAttribute("href", `tel:+${number.replace(/\D/g, "")}`);
  await expect(page.getByText("Broj vide igrači s računom.", {exact: true})).toHaveCount(0);
  await healthy(page);
});

// #142: "Sjedni za stol." is mounted once in the layout, so it outlived the page that opened it: Back went to the
// Burza list and left the sheet open there, its Prijavi se still pointing to the ad. Like every other sheet, Back
// closes it first and stays on the ad; the next Back leaves the ad with no sheet.
test("Back zatvara Sjedni za stol. otvoren s oglasa i ostaje na oglasu, a sljedeći Back vodi na Burzu bez njega (#142)", async ({as, db, world, healthy}) => {
  const ad = world.ads.availablePartner;
  const {player} = await db.marketPost.findUniqueOrThrow({where: {id: ad.id}, include: {player: true}});
  const page = await as("guest");
  await page.goto("/burza");
  await page.getByRole("tabpanel", {name: "Sve"}).getByRole("link", {name: `${player.first_name} ${player.last_name}`}).click();
  await expect(page).toHaveURL(new RegExp(`/burza/${ad.id}$`));
  const prijavi = page.getByRole("button", {name: "Prijavi se da vidiš broj"});
  await prijavi.click();
  const sheet = page.getByRole("dialog", {name: "Sjedni za stol."});
  await expect(sheet).toBeVisible();

  await page.goBack();
  await expect(sheet).toBeHidden();
  await expect(page).toHaveURL(new RegExp(`/burza/${ad.id}$`));
  await expect(prijavi).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(/\/burza$/);
  await expect(page.getByRole("tabpanel", {name: "Sve"})).toBeVisible();
  await expect(sheet).toBeHidden();
  await healthy(page);
});
