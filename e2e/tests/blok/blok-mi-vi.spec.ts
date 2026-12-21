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

// Upis igre's layout, Bela's chain of 7–9 Dec (DECISIONS 130–134, 140; canvas A6.1) on Treseta's hand, which has no
// Tko je zvao: the sides' boxes, Zvanja (3, 4, Obriši zvanja) and the keypad with Ručno, Nazad and Spremi.
async function openEntry(page: import("@playwright/test").Page) {
  await page.goto("/blok/mi-vi/nova");
  await page.getByRole("button", {name: "Kreni"}).click();
  await page.getByRole("button", {name: "Upiši igru", exact: true}).click();
  await expect(page.getByRole("heading", {name: /^Upis igre, \d+\. igra$/})).toBeAttached();
}
const scrolls = (page: import("@playwright/test").Page) =>
  page.evaluate(() => [...document.querySelectorAll("main, main *")].some((e) => getComputedStyle(e).overflowY === "auto" && e.scrollHeight > e.clientHeight + 1));

test("Upis igre: kartica strane pokazuje bodove igre i zvanja, a dolje ukupno", async ({as, healthy}) => {
  const page = await as("guest");
  await openEntry(page);
  const keypad = page.getByRole("group", {name: "Bodovi igre"});
  const box = (name: string) => page.getByRole("radiogroup", {name: "Igra: upis za ekipu"}).getByRole("radio", {name: new RegExp(`^${name}: igra \\d+$`)});
  // Mi took 7 with a three: 7 and +3 large, 10 under Ukupno; Vi the rest of 11, 4
  await keypad.getByRole("button", {name: "7", exact: true}).click();
  await page.getByRole("group", {name: "Mi", exact: true}).getByRole("button", {name: /^Zvanje 3(,|$)/}).click();
  await expect(box("Mi")).toHaveText(/^Mi\s*7\s*\+3\s*Ukupno\s*10$/);
  await expect(box("Vi")).toHaveText(/^Vi\s*4\s*\+0\s*Ukupno\s*4$/);
  // Ručno: no zvanja, so no pill, and each side typed on its own
  await keypad.getByRole("button", {name: "Ručno"}).click();
  await expect(page.getByRole("button", {name: /^Zvanje 3/})).toHaveCount(0);
  await keypad.getByRole("button", {name: "Obriši bodove"}).click();
  await keypad.getByRole("button", {name: "5", exact: true}).click();
  await box("Vi").click();
  await keypad.getByRole("button", {name: "2", exact: true}).click();
  // each side its own points, and the total is the points (no zvanja on a custom hand)
  await expect(box("Mi")).toHaveText(/^Mi\s*5\s*Ukupno\s*5$/);
  await expect(box("Vi")).toHaveText(/^Vi\s*2\s*Ukupno\s*2$/);
  await page.getByRole("button", {name: "Nazad", exact: true}).click();
  await healthy(page);
});

test("Upis igre stane na ekran bez listanja: iPhone 16 s početnog zaslona i u Safariju, iPhone SE i preglednik s trakama", async ({as, healthy}) => {
  const page = await as("guest");
  await openEntry(page);
  const parts = [
    ...(await page.getByRole("radiogroup", {name: "Igra: upis za ekipu"}).getByRole("radio").all()),
    ...(await page.getByRole("group", {name: "Mi", exact: true}).getByRole("button").all()),
    ...(await page.getByRole("group", {name: "Bodovi igre"}).getByRole("button").all()),
    page.getByRole("button", {name: "Nazad", exact: true}),
    page.getByRole("button", {name: "Spremi", exact: true}),
  ];
  // 2 sides, 3 · 4 · Obriši zvanja, 12 keys, Nazad and Spremi
  expect(parts).toHaveLength(19);
  for (const [width, height] of [[393, 759], [393, 659], [390, 664], [375, 667], [360, 660], [375, 553], [390, 745], [393, 730], [412, 722], [390, 751]]) {
    await page.setViewportSize({width, height});
    for (const part of parts) await expect(part, `${width} × ${height}`).toBeInViewport({ratio: 1});
    expect(await scrolls(page), `${width} × ${height}`).toBe(false);
  }
  await page.setViewportSize({width: 390, height: 844});
  await healthy(page);
});

test("Upis igre ispod statusne trake: kartice se spuste iz iOS-ove maglice do 16 px, a ispod Spremi je sigurna zona ili 24 px", async ({as, healthy}) => {
  const page = await as("guest");
  await openEntry(page);
  const cards = page.getByRole("radiogroup", {name: "Igra: upis za ekipu"});
  const spremi = page.getByRole("button", {name: "Spremi", exact: true});
  const cdp = await page.context().newCDPSession(page);
  const phone = async (width: number, height: number, top: number, bottom: number) => {
    await cdp.send("Emulation.setSafeAreaInsetsOverride", {insets: {top, bottom, left: 0, right: 0}});
    await page.setViewportSize({width, height});
    for (const part of [cards, page.getByRole("group", {name: "Bodovi igre"}).getByRole("button").last(), spremi]) await expect(part, `${width} × ${height}, ${top}/${bottom}`).toBeInViewport({ratio: 1});
    await expect.poll(() => scrolls(page), `${width} × ${height}, ${top}/${bottom}`).toBe(false);
    const s = (await spremi.boundingBox())!;
    expect(s.y + s.height, `${width} × ${height}: Spremi above the bottom safe area`).toBeLessThanOrEqual(height - Math.max(24, bottom) + 0.5);
    return (await cards.boundingBox())!.y;
  };
  // an iPhone 16 from the home screen: 59 + 18 px, then the whole 16 px; the same with a 34 px bottom inset (#129)
  expect(await phone(393, 852, 59, 0)).toBeCloseTo(93, 0);
  expect(await phone(393, 852, 59, 34)).toBeCloseTo(93, 0);
  // a 13 mini from the home screen (50 / 34): at most the 16 px
  const mini = await phone(375, 812, 50, 34);
  expect(mini).toBeGreaterThanOrEqual(68);
  expect(mini).toBeLessThanOrEqual(84.5);
  // an iPhone SE from the home screen: a 20 px status bar, 16 px lower; no status bar: where they were
  expect(await phone(375, 667, 20, 0)).toBeCloseTo(54, 0);
  expect(await phone(393, 659, 0, 0)).toBeCloseTo(18, 0);
  await healthy(page);
});

test("Upis igre koristi cijeli ekran: kartice strana, razmaci i tipke rastu s mjestom, a razmak iznad Nazad · Spremi jednak je razmacima između dijelova", async ({as, healthy}) => {
  const page = await as("guest");
  await openEntry(page);
  const box = async (l: ReturnType<typeof page.getByRole>) => (await l.boundingBox())!;
  const layout = async () => {
    const cards = await box(page.getByRole("radiogroup", {name: "Igra: upis za ekipu"}));
    const zvanja = await box(page.getByRole("group", {name: "Mi", exact: true}));
    const keys = page.getByRole("group", {name: "Bodovi igre"});
    const keypad = await box(keys);
    const top = async (name: string) => (await box(page.getByRole("heading", {name, exact: true}))).y;
    const gaps = [
      (await top("Zvanja")) - (cards.y + cards.height),
      (await top("Igra")) - (zvanja.y + zvanja.height),
      (await box(page.getByRole("button", {name: "Nazad", exact: true}))).y - (keypad.y + keypad.height),
    ];
    return {gaps, cards: cards.height, key: (await box(keys.getByRole("button", {name: "1", exact: true}))).height};
  };
  const cdp = await page.context().newCDPSession(page);
  // [screen, width, height, safe area top / bottom, the least gap, sides' box and key there]
  const screens = [
    ["iPhone 16 s početnog zaslona", 393, 852, 59, 0, 16, 106, 52],
    ["iPhone 16 Pro Max s početnog zaslona", 440, 956, 62, 34, 16, 106, 52],
    ["iPhone 16 u Safariju", 393, 659, 0, 0, 10, 88, 40],
    ["iPhone u Safariju sa smanjenim trakama", 390, 745, 0, 0, 10, 88, 40],
    ["iPhone SE u Safariju", 375, 553, 0, 0, 8, 76, 35],
  ] as const;
  for (const [name, width, height, top, bottom, gap, cards, key] of screens) {
    await cdp.send("Emulation.setSafeAreaInsetsOverride", {insets: {top, bottom, left: 0, right: 0}});
    await page.setViewportSize({width, height});
    await expect.poll(() => scrolls(page), `${name}: nothing scrolls`).toBe(false);
    const l = await layout();
    expect(Math.max(...l.gaps) - Math.min(...l.gaps), `${name}: gaps ${l.gaps.map(Math.round)}`).toBeLessThanOrEqual(1);
    expect(Math.min(...l.gaps), `${name}: gap`).toBeGreaterThan(gap + 1);
    expect(l.cards, `${name}: sides' boxes`).toBeGreaterThan(cards + 2);
    expect(l.key, `${name}: key`).toBeGreaterThan(key + 1);
    await expect(page.getByRole("button", {name: "Spremi", exact: true}), name).toBeInViewport({ratio: 1});
  }
  await healthy(page);
});

// Treseta's canvas "Upis igre: zvanja u redu tipki" (the user 20.12., option B; BELA_SYNC.md Differences): 3 · 4 ·
// Obriši zvanja are one row of keys like the keypad's, the keys take most of the room, the boxes stay about Bela's
// height and 12 % more with large numbers (two digits at most), and without zvanja the row's place stays empty.
test("Upis igre: 3, 4 i Obriši zvanja su red tipki kao tipke bodova, kutije su niže s velikim brojkama, a bez zvanja tipke ostaju na mjestu", async ({as, healthy}) => {
  const page = await as("guest");
  await openEntry(page);
  const cdp = await page.context().newCDPSession(page);
  const box = async (l: ReturnType<typeof page.getByRole>) => (await l.boundingBox())!;
  const keypad = page.getByRole("group", {name: "Bodovi igre"});
  const zvanja = page.getByRole("group", {name: "Mi", exact: true});
  const side = page.getByRole("radiogroup", {name: "Igra: upis za ekipu"}).getByRole("radio").first();
  const fontOf = (l: ReturnType<typeof page.getByRole>, text: string) =>
    l.getByText(text, {exact: true}).first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize));

  // an iPhone Pro Max from the home screen (430 × 932, 59 / 34)
  await cdp.send("Emulation.setSafeAreaInsetsOverride", {insets: {top: 59, bottom: 34, left: 0, right: 0}});
  await page.setViewportSize({width: 430, height: 932});
  await expect.poll(() => scrolls(page)).toBe(false);
  const one = await box(keypad.getByRole("button", {name: "1", exact: true}));
  const row = [
    await box(zvanja.getByRole("button", {name: /^Zvanje 3(,|$)/})),
    await box(zvanja.getByRole("button", {name: /^Zvanje 4(,|$)/})),
    await box(zvanja.getByRole("button", {name: "Obriši zvanja"})),
  ];
  // the three in one row, each the size of a key of the keypad, and the keys large
  for (const k of row) {
    expect(Math.abs(k.y - row[0].y), "one row").toBeLessThan(1);
    expect(Math.abs(k.width - one.width), "as wide as a key").toBeLessThan(1);
    expect(Math.abs(k.height - one.height), "as high as a key").toBeLessThan(1);
  }
  expect(one.height).toBeGreaterThan(80);
  // the sides' box about 148 px (Bela's there about 132, and 12 % more), its game points about 60 px, Ukupno's 26
  const sideBox = await box(side);
  expect(sideBox.height).toBeGreaterThan(138);
  expect(sideBox.height).toBeLessThan(158);
  await keypad.getByRole("button", {name: "7", exact: true}).click();
  await expect(side).toHaveText(/^Mi\s*7\s*\+0\s*Ukupno\s*7$/);
  expect(await fontOf(side, "7")).toBeGreaterThan(54);
  expect(await fontOf(side, "Mi")).toBe(19);
  expect(await side.locator("span").filter({hasText: /^7$/}).last().evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBe(26);

  // Ručno: no zvanja, the row's place stays empty, the keys and the boxes where they were
  const spremi = await box(page.getByRole("button", {name: "Spremi", exact: true}));
  await keypad.getByRole("button", {name: "Ručno"}).click();
  await expect(page.getByRole("heading", {name: "Igra · ručni unos"})).toBeAttached();
  await expect(zvanja).toHaveCount(0);
  await expect(page.getByRole("heading", {name: "Zvanja", exact: true})).toHaveCount(0);
  const after = await box(keypad.getByRole("button", {name: "1", exact: true}));
  expect(Math.abs(after.y - one.y), "the keys stay put").toBeLessThan(1);
  expect(Math.abs(after.height - one.height), "the keys keep their size").toBeLessThan(1);
  expect(Math.abs((await box(side)).height - sideBox.height)).toBeLessThan(1);
  expect(Math.abs((await box(page.getByRole("button", {name: "Spremi", exact: true}))).y - spremi.y)).toBeLessThan(1);
  // the hidden row can't be reached by Tab either: Shift+Tab from the keypad's first key doesn't land on the zvanja row
  await keypad.getByRole("button", {name: "1", exact: true}).focus();
  await page.keyboard.press("Shift+Tab");
  expect(await page.evaluate(() => document.activeElement?.textContent ?? "")).not.toMatch(/Obriši zvanja|^[34]$/);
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
    await expect(page.getByRole("heading", {name: "Upis igre, ispravak 1. igre"})).toBeAttached();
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
