// Trešeta blok's Mi · Vi (Bela's REDESIGN_PLAN.md package 5; canvas BlokPrazno, BlokMiVi, BlokSpMiVi, BlokUpisIgre,
// BlokSpMiViKraj): a guest plays on the phone (answer 8), hands are scored by the league's rules (Treseta's: 11 a hand,
// zvanja 3 and 4, Ručno, "s ovim dosta", a level score raising the target), a side reaching the target ends the partija
// with Završi partiju, the win screen counts the serija, Restart starts only the partija again (note d1); a guest's
// Mi · Vi goes to the account after logging in (answer 42), where it is kept on the server and played on through the
// API (a correction, Završi partiju, Nova partija, Restart, and a new Mi · Vi replacing it). Blok's
// Mi · Vi row with no hand in its partija opens the last finished partija's win screen, on the phone and on the server
// (DECISIONS 125).
import {expect, PASSWORD, test} from "../../helpers/fixtures";
import {blokPlayers, enterHand, handRow} from "../../helpers/blok";
import {expectNewestFirst} from "../../helpers/scorepad";

test("gost igra Mi · Vi do 31: igre, Kraj partije i Završi partiju, pobjeda, nova partija, Restart briše samo partiju, a red na Bloku otvara ekran pobjede", async ({as, healthy}) => {
  const page = await as("guest");
  await page.goto("/blok");
  await expect(page.getByRole("heading", {name: "Tvoj trešeta blok"})).toBeVisible();
  await page.getByRole("link", {name: /Mi protiv Vi/}).click();
  await expect(page).toHaveURL(/\/blok\/mi-vi\/nova$/);
  await page.getByRole("radiogroup", {name: "Igra se do"}).getByRole("radio", {name: "31"}).click();
  await page.getByRole("button", {name: "Kreni"}).click();
  await expect(page).toHaveURL(/\/blok\/mi-vi$/);
  await healthy(page);

  // the bar: Restart is a round icon (no word) next to Home, and "31 · sa zvanjima" sits in the middle of the row
  const restart = page.getByRole("button", {name: "Restart: partija ispočetka"});
  await expect(restart).toHaveText("");
  const header = page.locator("header").filter({has: page.getByRole("button", {name: "Natrag"})});
  const bar = (await header.boundingBox())!;
  const title = (await header.getByText(/31 · sa zvanjima/i).boundingBox())!;
  expect(Math.abs(title.x + title.width / 2 - (bar.x + bar.width / 2))).toBeLessThan(2);

  // 11 : 0 and a three for Mi: 14 : 0, three times
  for (const n of [1, 2, 3]) {
    await page.getByRole("button", {name: "Upiši igru", exact: true}).click();
    await enterHand(page, {side: "Mi", points: "11", zvanja: [3]});
    await expect(handRow(page, n)).toHaveAccessibleName(new RegExp(`^Igra ${n}: 14 prema 0, ukupno ${14 * n} prema 0`));
  }
  // the hand played last at the top of the list
  await expectNewestFirst(page, 3);
  // 42 reached the target: no more hands, Završi partiju in Mi's colour
  await expect(page.getByText(/Pobjednik partije: Mi\./)).toBeVisible();
  await expect(page.getByRole("button", {name: "Upiši igru", exact: true})).toHaveCount(0);
  await page.getByRole("button", {name: "Završi partiju"}).click();

  await expect(page.getByRole("heading", {name: "Pobjeda, Mi!"})).toBeAttached();
  const tabpanel = page.getByRole("tabpanel");
  await expect(tabpanel.getByRole("row", {name: /Zvanja/})).toHaveText(/9\s*Zvanja\s*0/);
  await expect(tabpanel.getByRole("row", {name: /Kaput/})).toHaveText(/3\s*Kaput\s*0/);
  await page.getByRole("tab", {name: "Ukupno"}).click();
  await expect(tabpanel.getByText("42 boda")).toBeVisible();
  await healthy(page);

  // canvas Scorepad P2.2: Gotovo and Podijeli in the top corners, Nova serija and Nova partija at the bottom, all four
  // on screen without scrolling also in a phone browser with its bars (390 × 664)
  await page.setViewportSize({width: 390, height: 664});
  for (const action of [
    page.getByRole("link", {name: "Gotovo"}),
    page.getByRole("button", {name: "Podijeli"}),
    page.getByRole("link", {name: "Nova serija"}),
    page.getByRole("button", {name: "Nova partija"}),
  ]) {
    await expect(action).toBeInViewport({ratio: 1});
  }
  await page.setViewportSize({width: 390, height: 844});

  // the next partija of the same serija: Mi has one win; Vi's board opens the entry on Vi
  await page.getByRole("button", {name: "Nova partija"}).click();
  await expect(page.getByRole("img", {name: "Pobjede u seriji: 1"})).toBeVisible();
  await page.getByRole("button", {name: "Upiši igru, bodovi za Vi"}).click();
  await expect(page.getByRole("radio", {name: /^Vi: igra/})).toHaveAttribute("aria-checked", "true");
  await enterHand(page, {side: "Vi", points: "11"});
  await expect(handRow(page, 1)).toHaveAccessibleName(/^Igra 1: 0 prema 11,/);
  // Restart: the partija from 0 : 0 again, no question; the win stays
  await page.getByRole("button", {name: "Restart: partija ispočetka"}).click();
  await expect(page.getByText("Još nema upisanih igara")).toBeVisible();
  await expect(page.getByRole("img", {name: "Pobjede u seriji: 1"})).toBeVisible();

  // it is on the phone: Blok lists it after a reload
  await page.goto("/blok");
  await expect(page.getByRole("link", {name: /^Mi · Vi, 1 : 0/})).toBeVisible();
  await healthy(page);

  // no hand in the partija: the row opens the finished partija's win screen, where the player picks what comes next
  await page.getByRole("link", {name: /^Mi · Vi, 1 : 0/}).click();
  await expect(page).toHaveURL(/\/blok\/mi-vi\/rezultat$/);
  await expect(page.getByRole("heading", {name: "Pobjeda, Mi!"})).toBeAttached();
  await expect(page.getByRole("tabpanel").getByRole("row", {name: /Zvanja/})).toHaveText(/9\s*Zvanja\s*0/);
  await expect(page.getByRole("link", {name: /Nova serija/})).toHaveAttribute("href", "/blok/mi-vi/nova?do=31&zvanja=1");
  await healthy(page);
  // Nova partija goes on with the empty partija already started, not a third one
  await page.getByRole("button", {name: "Nova partija"}).click();
  await expect(page).toHaveURL(/\/blok\/mi-vi$/);
  await expect(page.getByText("Još nema upisanih igara")).toBeVisible();
  await expect(page.getByRole("img", {name: "Pobjede u seriji: 1"})).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(window.localStorage.getItem("blok-mi-vi") ?? "{}").games?.length)).toBe(2);
});

// Treseta's own: as at a league table, level at the target the partija goes on to 10 more, and a side that calls
// "s ovim dosta" with a custom hand that reaches it wins with fewer points; a serija bez zvanja has no Zvanja keys
test("Mi · Vi do 31 bez zvanja: izjednačeno na cilju igra se do 41, a „s ovim dosta” s ručnom igrom pobjeđuje i s manje bodova", async ({as, healthy}) => {
  const page = await as("guest");
  await page.goto("/blok/mi-vi/nova");
  await page.getByRole("radiogroup", {name: "Igra se do"}).getByRole("radio", {name: "31"}).click();
  await page.getByRole("radiogroup", {name: "Zvanja"}).getByRole("radio", {name: "Bez zvanja"}).click();
  await page.getByRole("button", {name: "Kreni"}).click();
  await expect(page.getByText("31 · bez zvanja")).toBeVisible();

  // Ručno, 31 : 31: both reached the target and nobody called, so nobody has won and the target is 41
  await page.getByRole("button", {name: "Upiši igru", exact: true}).click();
  await expect(page.getByRole("button", {name: /^Zvanje 3/})).toHaveCount(0);
  await enterHand(page, {custom: {Mi: "31", Vi: "31"}, dosta: null});
  await expect(handRow(page, 1)).toHaveAccessibleName(/^Igra 1: 31 prema 31,/);
  await expect(page.getByRole("status").filter({hasText: "Izjednačeno · igra se do 41"})).toBeVisible();
  await expect(page.getByRole("button", {name: "Završi partiju"})).toHaveCount(0);
  // Ručno, 9 : 0: 40 : 31, nobody at 41, no question
  await page.getByRole("button", {name: "Upiši igru", exact: true}).click();
  await enterHand(page, {custom: {Mi: "9"}});
  await expect(handRow(page, 2)).toHaveAccessibleName(/^Igra 2: 9 prema 0, ukupno 40 prema 31/);

  // Ručno, 12 : 10: 52 : 41, both at the target; Vi called, so Vi wins with fewer points
  await page.getByRole("button", {name: "Upiši igru", exact: true}).click();
  const keys = page.getByRole("group", {name: "Bodovi igre"});
  await keys.getByRole("button", {name: "Ručno"}).click();
  await page.getByRole("radio", {name: /^Mi: igra/}).click();
  for (const d of "12") await keys.getByRole("button", {name: d, exact: true}).click();
  await page.getByRole("radio", {name: /^Vi: igra/}).click();
  for (const d of "10") await keys.getByRole("button", {name: d, exact: true}).click();
  await page.getByRole("button", {name: "Spremi", exact: true}).click();
  const ask = page.getByRole("dialog", {name: "Je li netko zvao „s ovim dosta”?"});
  await expect(ask.getByRole("button", {name: "Mi", exact: true})).toBeVisible();
  await ask.getByRole("button", {name: "Vi", exact: true}).click();
  await expect(handRow(page, 3)).toHaveAccessibleName(/^Igra 3: 12 prema 10, ukupno 52 prema 41/);
  await expect(page.getByText(/Pobjednik partije: Vi \(s ovim dosta\)\./)).toBeVisible();
  await page.getByRole("button", {name: "Završi partiju"}).click();
  await expect(page.getByRole("heading", {name: "Pobjeda, Vi!"})).toBeAttached();
  await expect(page.getByRole("tabpanel").getByRole("row", {name: /S ovim dosta/})).toHaveText(/0\s*S ovim dosta\s*1/);
  await healthy(page);
});

test("gostov Mi · Vi prelazi na račun nakon prijave, a na poslužitelju se igra dalje: ispravak igre, Završi partiju, nova partija, Restart i ekran pobjede iz reda na Bloku", async ({as, db, world, healthy}) => {
  const [me] = blokPlayers(world, 0, 1);
  await db.blokSeries.deleteMany({where: {owner_id: me.id}});
  try {
    const page = await as("guest");
    await page.goto("/blok/mi-vi/nova");
    await page.getByRole("radiogroup", {name: "Igra se do"}).getByRole("radio", {name: "31"}).click();
    await page.getByRole("button", {name: "Kreni"}).click();
    await page.getByRole("button", {name: "Upiši igru", exact: true}).click();
    await enterHand(page, {side: "Vi", points: "7", zvanja: [4]});
    await expect(handRow(page, 1)).toHaveAccessibleName(/^Igra 1: 4 prema 11,/);

    // the same phone logs in (the app's own login), then opens Blok
    const res = await page.request.post("/api/login", {data: {username: me.username, password: PASSWORD}, headers: {"X-Forwarded-For": "10.252.1.1"}});
    expect(res.ok()).toBeTruthy();
    await page.goto("/blok");
    // the unfinished partija is the navy card, and it is the account's now
    await expect(page.getByRole("region", {name: "Nedovršena partija, Mi 4 : Vi 11"})).toBeVisible();
    await expect.poll(() => db.blokHand.count({where: {game: {series: {kind: "MI_VI", owner_id: me.id}}}})).toBe(1);
    expect(await page.evaluate(() => window.localStorage.getItem("blok-mi-vi"))).toBeNull();

    // a correction of the first hand: Mi took 11 and had a four, Vi keeps its four
    await page.getByRole("link", {name: "Nastavi"}).click();
    await handRow(page, 1).click();
    await expect(page.getByText("Ispravak 1. igre")).toBeVisible();
    await enterHand(page, {side: "Mi", points: "11", zvanja: [4]});
    await expect(handRow(page, 1)).toHaveAccessibleName(/^Igra 1: 15 prema 4,/);
    // 11 with a three and a four: 33 reached 31, Završi partiju on the server
    await page.getByRole("button", {name: "Upiši igru", exact: true}).click();
    await enterHand(page, {side: "Mi", points: "11", zvanja: [3, 4]});
    await page.getByRole("button", {name: "Završi partiju"}).click();
    await expect(page.getByRole("heading", {name: "Pobjeda, Mi!"})).toBeAttached();
    // Nova partija, a hand of Vi, then Restart: the partija from 0 : 0, the win kept
    await page.getByRole("button", {name: "Nova partija"}).click();
    await expect(page.getByRole("img", {name: "Pobjede u seriji: 1"})).toBeVisible();
    await page.getByRole("button", {name: "Upiši igru, bodovi za Vi"}).click();
    await enterHand(page, {side: "Vi", points: "11"});
    await expect(handRow(page, 1)).toHaveAccessibleName(/^Igra 1: 0 prema 11,/);
    await page.getByRole("button", {name: "Restart: partija ispočetka"}).click();
    await expect(page.getByText("Još nema upisanih igara")).toBeVisible();

    const games = await db.blokGame.findMany({where: {series: {kind: "MI_VI", owner_id: me.id}}, orderBy: {id: "asc"}, include: {_count: {select: {hands: true}}}});
    expect(games.map((g) => [g.winner, g.score1, g.score2, g._count.hands])).toEqual([
      [1, 33, 4, 2],
      [null, 0, 0, 0],
    ]);
    await healthy(page);

    // Blok's row opens the finished partija's win screen from the server: Mi's zvanja 4 and 7, Vi's four
    await page.goto("/blok");
    await page.getByRole("link", {name: /^Mi · Vi, 1 : 0/}).click();
    await expect(page).toHaveURL(/\/blok\/mi-vi\/rezultat$/);
    await expect(page.getByRole("heading", {name: "Pobjeda, Mi!"})).toBeAttached();
    await expect(page.getByRole("tabpanel").getByRole("row", {name: /Zvanja/})).toHaveText(/11\s*Zvanja\s*4/);
    await expect(page.getByRole("link", {name: /Nova serija/})).toHaveAttribute("href", "/blok/mi-vi/nova?do=31&zvanja=1");
    await healthy(page);
    // Nova partija there goes on with the empty partija already open on the server, not a third one
    await page.getByRole("button", {name: "Nova partija"}).click();
    await expect(page).toHaveURL(/\/blok\/mi-vi$/);
    await expect(page.getByText("Još nema upisanih igara")).toBeVisible();
    const after = await db.blokGame.findMany({where: {series: {kind: "MI_VI", owner_id: me.id}}, orderBy: {id: "asc"}});
    expect(after.map((g) => g.id)).toEqual(games.map((g) => g.id));

    // a new Mi · Vi from Nova partija replaces this one, as the line over Kreni says (answer 36)
    await page.goto("/blok/mi-vi/nova");
    await expect(page.getByText("Kreni počinje novi Mi · Vi od 0 : 0 umjesto 1 : 0.")).toBeVisible();
    await page.getByRole("button", {name: "Kreni"}).click();
    await expect(page).toHaveURL(/\/blok\/mi-vi$/);
    await expect(page.getByRole("img", {name: "Pobjede u seriji: 0"}).first()).toBeVisible();
    const series = await db.blokSeries.findMany({where: {kind: "MI_VI", owner_id: me.id}, include: {games: true}});
    expect(series.map((x) => [x.target, x.games.length, x.games[0].finished_at])).toEqual([[41, 1, null]]);
  } finally {
    await db.blokSeries.deleteMany({where: {owner_id: me.id}});
  }
});
