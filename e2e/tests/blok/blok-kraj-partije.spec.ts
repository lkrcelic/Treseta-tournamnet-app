// Kraj partije in Trešeta blok (Treseta only, BELA_SYNC.md Differences; the user 20.12., canvas "Nova partija (Kraj
// partije)"): Nova serija has Kraj partije under Zvanja, S ovim dosta by default or Na prolaz, as a tournament's, and an
// (i) across from the titles of Zvanja and Kraj partije that opens what they mean; the settings are lower, so that all
// of them and Kreni fit on the phone. A serija "na prolaz" has Kaput in Ručno's place, plays one more hand at a level
// score at or above the target and is won by the side with more points. The teams are the test's own.
import {expect, test} from "../../helpers/fixtures";
import {blokPlayers, blokTeam, dropTeams, enterHand, handRow} from "../../helpers/blok";

const PREFIX = "Blok e2e Kraj ";

const scrolls = (page: import("@playwright/test").Page) =>
  page.evaluate(() => [...document.querySelectorAll("main, main *")].some((e) => getComputedStyle(e).overflowY === "auto" && e.scrollHeight > e.clientHeight + 1));

test("Nova serija: Kraj partije pod Zvanjima, S ovim dosta zadano, (i) uz Zvanja i Kraj partije objašnjavaju, a sve stane bez listanja", async ({as, healthy}) => {
  const page = await as("guest");
  await page.goto("/blok/mi-vi/nova");
  const end = page.getByRole("radiogroup", {name: "Kraj partije"});
  await expect(end.getByRole("radio", {name: "S ovim dosta"})).toHaveAttribute("aria-checked", "true");
  await expect(end.getByRole("radio", {name: "Na prolaz"})).toHaveAttribute("aria-checked", "false");
  // the order: Tko igra, Igra se do, Zvanja, Kraj partije, Smjer miješanja
  await expect(page.getByRole("heading", {level: 2})).toHaveText(["Tko igra", "Igra se do", "Zvanja", "Kraj partije", "Smjer miješanja"]);
  // Koja su zvanja is the (i) across from Zvanja now, not a link under it
  const zvanjaTitle = await page.getByRole("heading", {name: "Zvanja", exact: true}).boundingBox();
  const zvanjaInfo = await page.getByRole("button", {name: "Koja su zvanja"}).boundingBox();
  expect(Math.abs(zvanjaInfo!.y + zvanjaInfo!.height / 2 - (zvanjaTitle!.y + zvanjaTitle!.height / 2)), "on the title's line").toBeLessThan(3);
  expect(zvanjaInfo!.x, "on the right").toBeGreaterThan(300);
  await page.getByRole("button", {name: "Koja su zvanja"}).click();
  const zvanja = page.getByRole("dialog", {name: "Zvanja"});
  await expect(zvanja.getByText("Četiri asa")).toBeVisible();
  await zvanja.getByRole("button", {name: "Zatvori"}).click();
  await expect(zvanja).toBeHidden();
  // what each Kraj partije means
  await page.getByRole("button", {name: "Što je kraj partije"}).click();
  const sheet = page.getByRole("dialog", {name: "Kraj partije"});
  await expect(sheet.getByRole("region", {name: "S ovim dosta"})).toContainText("zadano");
  await expect(sheet.getByRole("region", {name: "Na prolaz"})).toContainText("Pobjeđuje ekipa s više bodova kad netko dođe do cilja.");
  await expect(sheet.getByRole("region", {name: "Na prolaz"})).toContainText("Kaput (11 : 0)");
  await sheet.getByRole("button", {name: "Zatvori"}).click();
  await expect(sheet).toBeHidden();
  // every setting and Kreni on the phone without a scroll, also on an iPhone SE
  for (const [width, height] of [
    [390, 844],
    [375, 667],
  ]) {
    await page.setViewportSize({width, height});
    for (const part of [page.getByRole("radiogroup", {name: "Smjer miješanja"}), page.getByRole("button", {name: "Kreni"})]) await expect(part, `${width} × ${height}`).toBeInViewport({ratio: 1});
    expect(await scrolls(page), `${width} × ${height}`).toBe(false);
  }
  await page.setViewportSize({width: 390, height: 844});
  await healthy(page);
});

test("Mi · Vi na prolaz: Kaput umjesto Ručno, izjednačeno na cilju još jedna igra, pobjeđuje ekipa s više bodova, a Nova serija pamti kraj", async ({as, healthy}) => {
  const page = await as("guest");
  await page.goto("/blok/mi-vi/nova");
  await page.getByRole("radiogroup", {name: "Igra se do"}).getByRole("radio", {name: "31"}).click();
  await page.getByRole("radiogroup", {name: "Kraj partije"}).getByRole("radio", {name: "Na prolaz"}).click();
  await page.getByRole("button", {name: "Kreni"}).click();
  await expect(page).toHaveURL(/\/blok\/mi-vi$/);
  await expect(page.getByText("31 · sa zvanjima · na prolaz")).toBeVisible();

  // Kaput in Ručno's place: 11 : 0 to the picked side, with its zvanja
  await page.getByRole("button", {name: "Upiši igru", exact: true}).click();
  const keys = page.getByRole("group", {name: "Bodovi igre"});
  await expect(keys.getByRole("button", {name: "Ručno"})).toHaveCount(0);
  await page.getByRole("radiogroup", {name: "Igra: upis za ekipu"}).getByRole("radio", {name: /^Mi: igra/}).click();
  await page.getByRole("button", {name: /^Zvanje 3(,|$)/}).click();
  await keys.getByRole("button", {name: "Kaput: 11 : 0"}).click();
  await page.getByRole("button", {name: "Spremi", exact: true}).click();
  await expect(handRow(page, 1)).toHaveAccessibleName(/^Igra 1: 14 prema 0,/);
  await page.getByRole("button", {name: "Restart: partija ispočetka"}).click();
  await expect(page.getByText("Još nema upisanih igara")).toBeVisible();

  // level at the target: 33 : 33, one more hand, then the side with more points
  for (const [side, points] of [
    ["Mi", "11"],
    ["Vi", "11"],
    ["Mi", "11"],
    ["Vi", "11"],
    ["Mi", "6"],
    ["Vi", "6"],
  ] as const) {
    await page.getByRole("button", {name: "Upiši igru", exact: true}).click();
    await enterHand(page, {side, points});
  }
  await expect(handRow(page, 6)).toHaveAccessibleName(/^Igra 6: 5 prema 6, ukupno 33 prema 33/);
  await expect(page.getByRole("status").filter({hasText: "Izjednačeno · još jedna igra"})).toBeVisible();
  await expect(page.getByRole("button", {name: "Završi partiju"})).toHaveCount(0);
  // 40 : 37: Mi past 31 with more points, though 41 isn't reached ("s ovim dosta" it would play on to 41)
  await page.getByRole("button", {name: "Upiši igru", exact: true}).click();
  await enterHand(page, {side: "Vi", points: "4"});
  await expect(handRow(page, 7)).toHaveAccessibleName(/^Igra 7: 7 prema 4, ukupno 40 prema 37/);
  await page.getByRole("button", {name: "Završi partiju"}).click();
  await expect(page.getByRole("heading", {name: "Pobjeda, Mi!"})).toBeAttached();
  // Nova serija keeps the serija's Kraj partije
  await expect(page.getByRole("link", {name: /Nova serija/})).toHaveAttribute("href", "/blok/mi-vi/nova?do=31&zvanja=1&kraj=prolaz");
  await page.getByRole("link", {name: /Nova serija/}).click();
  await expect(page.getByRole("radiogroup", {name: "Kraj partije"}).getByRole("radio", {name: "Na prolaz"})).toHaveAttribute("aria-checked", "true");
  await healthy(page);
});

test("prijavljeni igrač: Mi · Vi na prolaz se sprema na poslužitelju i semafor ga pokazuje", async ({as, db, world, healthy}) => {
  const [me] = blokPlayers(world, 28, 1);
  await db.blokSeries.deleteMany({where: {owner_id: me.id}});
  try {
    const page = await as(me.username);
    await page.goto("/blok/mi-vi/nova");
    await page.getByRole("radiogroup", {name: "Kraj partije"}).getByRole("radio", {name: "Na prolaz"}).click();
    await page.getByRole("button", {name: "Kreni"}).click();
    await expect(page).toHaveURL(/\/blok\/mi-vi$/);
    await expect(page.getByText("41 · sa zvanjima · na prolaz")).toBeVisible();
    const series = await db.blokSeries.findFirstOrThrow({where: {kind: "MI_VI", owner_id: me.id}, select: {match_end: true}});
    expect(series.match_end).toBe("NA_PROLAZ");
    // the server refuses what the screen doesn't offer: a custom hand
    const view = await page.request.get("/api/blok/mi-vi");
    const gameId = ((await view.json()) as {id: number}).id;
    const custom = await page.request.post(`/api/blok/games/${gameId}/hands`, {
      data: {hand: {gamePoints: [20, 9], zvanja: [{"3": 0, "4": 0}, {"3": 0, "4": 0}], custom: true, dosta: null}, expectedHands: 0},
    });
    expect(custom.ok()).toBe(false);
    expect(await custom.text()).toContain("Na prolaz nema ručnog unosa");
    expect(await db.blokHand.count({where: {game_id: gameId}})).toBe(0);
    await healthy(page);
  } finally {
    await db.blokSeries.deleteMany({where: {owner_id: me.id}});
  }
});

test("ekipe iz aplikacije: Kraj partije Na prolaz ide u seriju, a upis igre ima Kaput", async ({as, db, world, healthy}) => {
  await dropTeams(db, PREFIX);
  const [a1, a2, b1, b2] = blokPlayers(world, 24, 4);
  await blokTeam(db, `${PREFIX}Asovi`, [a1.id, a2.id]);
  const theirs = await blokTeam(db, `${PREFIX}Baje`, [b1.id, b2.id]);
  try {
    const page = await as(a1.username);
    await page.goto("/blok/nova");
    await page.getByRole("link", {name: /Ekipe iz aplikacije/}).click();
    await page.getByRole("button", {name: new RegExp(`^${theirs.name}`)}).click();
    await page.getByRole("button", {name: "Kreni"}).click();
    const end = page.getByRole("radiogroup", {name: "Kraj partije"});
    await expect(end.getByRole("radio", {name: "S ovim dosta"})).toHaveAttribute("aria-checked", "true");
    await end.getByRole("radio", {name: "Na prolaz"}).click();
    await expect(page).toHaveURL(/kraj=prolaz/);
    await page.getByRole("button", {name: "Dalje"}).click();
    await page.getByRole("button", {name: "Započni igru"}).click();
    await expect(page).toHaveURL(/\/blok\/partija\/\d+$/);
    const gameId = Number(page.url().split("/").pop());
    const series = await db.blokSeries.findFirstOrThrow({where: {games: {some: {id: gameId}}}, select: {match_end: true}});
    expect(series.match_end).toBe("NA_PROLAZ");
    await page.getByRole("button", {name: "Upiši igru", exact: true}).click();
    await expect(page.getByRole("group", {name: "Bodovi igre"}).getByRole("button", {name: "Kaput: 11 : 0"})).toBeVisible();
    await expect(page.getByRole("group", {name: "Bodovi igre"}).getByRole("button", {name: "Ručno"})).toHaveCount(0);
    await page.getByRole("button", {name: "Nazad", exact: true}).click();
    await healthy(page);
  } finally {
    await dropTeams(db, PREFIX);
  }
});
