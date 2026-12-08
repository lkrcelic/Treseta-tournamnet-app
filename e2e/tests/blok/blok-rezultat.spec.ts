// Trešeta blok's win screen opened again (Bela's DECISIONS 125; canvas BlokKraj, BlokKrajUkupno, BlokDijeli): a
// serija's row on Blok opens its last finished partija's win screen instead of starting a new partija, Povijest opens
// a partija's win screen as it was when it ended (the serija's tally after it), and there the player picks Nova
// partija (Tko igra) or Nova serija (the same teams' settings); a serija with a partija being played opens its
// scorepad. Podijeli rezultat has one look and no Spremi sliku: Pošalji hands the picture alone to the phone's sharing
// (a browser that can't share a file downloads it), and Poveznica. The teams are the tests' own, taken away after
// each.
import type {APIRequestContext, Page} from "@playwright/test";
import {expect, test} from "../../helpers/fixtures";
import {blokPlayers, blokTeam, dropTeams, enterHand} from "../../helpers/blok";
import type {Db} from "../../helpers/db";
import type {World} from "../../helpers/world";

const PREFIX = "Blok rezultat ";

// Two teams of the tests' own players (11 and 13–15: no other blok spec plays them) and a serija to 31 between them,
// played through the app's own routes on Treseta's hands: we win each partija in `wins` 42 : 0 (three hands of 11 with a
// three), they win each other 0 : 33 (three hands of 11). The teams' names start with PREFIX unless a test gives its own.
async function playedSerija(api: (who: string) => Promise<APIRequestContext>, db: Db, world: World["catalog"], wins: boolean[], names: [string, string] = [`${PREFIX}Asovi`, `${PREFIX}Baje`]) {
  const [a1, a2, b1] = blokPlayers(world, 13, 3);
  const [b2] = blokPlayers(world, 11, 1);
  const ours = await blokTeam(db, names[0], [a1.id, a2.id]);
  const theirs = await blokTeam(db, names[1], [b1.id, b2.id]);
  const req = await api(a1.username);
  const players = [
    [a1.id, a2.id],
    [b1.id, b2.id],
  ];
  const ok = async (r: Promise<{ok: () => boolean; json: () => Promise<unknown>}>) => {
    const res = await r;
    expect(res.ok()).toBeTruthy();
    return res;
  };
  // the routes that start a partija answer with it; a hand and Završi partiju answer 204 or the winner
  const started = async (r: ReturnType<APIRequestContext["post"]>) => ((await (await ok(r)).json()) as {gameId: number}).gameId;
  const none = {"3": 0, "4": 0};
  const hand = (gamePoints: number[], threes: [number, number]) => ({
    data: {hand: {gamePoints, zvanja: [{...none, "3": threes[0]}, {...none, "3": threes[1]}], custom: false, dosta: null}, expectedHands: null},
  });
  const games: number[] = [];
  let seriesId = 0;
  for (const won of wins) {
    const gameId = games.length
      ? await started(req.post(`/api/blok/series/${seriesId}/games`, {data: {players}}))
      : await started(req.post("/api/blok/series", {data: {team1Id: ours.id, team2Id: theirs.id, target: 31, declarations: true, players}}));
    if (!games.length) seriesId = (await db.blokGame.findUniqueOrThrow({where: {id: gameId}})).series_id;
    for (let i = 0; i < 3; i++) await ok(req.post(`/api/blok/games/${gameId}/hands`, won ? hand([11, 0], [1, 0]) : hand([0, 11], [0, 0])));
    await ok(req.post(`/api/blok/games/${gameId}/finish`));
    games.push(gameId);
  }
  return {a1, ours, theirs, seriesId, games};
}

test("red serije otvara ekran pobjede zadnje partije, Povijest ekran svoje partije sa serijom nakon nje, a odatle Nova partija ili Nova serija", async ({as, api, db, world, healthy}) => {
  await dropTeams(db, PREFIX);
  try {
    // we win the first partija 42 : 0, they the second 0 : 33
    const {a1, ours, theirs, seriesId, games: played} = await playedSerija(api, db, world, [true, false]);
    const [first, second] = played;

    // the serija's row, nothing being played: the second partija's win screen, not Tko igra for a new one
    const page = await as(a1.username);
    await page.goto("/blok");
    await page.getByRole("link", {name: `${ours.name} · ${theirs.name}, 1 : 1`}).click();
    await expect(page).toHaveURL(new RegExp(`/blok/partija/${second}$`));
    await expect(page.getByRole("heading", {name: `Pobjeda, ${theirs.name}!`})).toBeAttached();
    await expect(page.getByRole("button", {name: "Nova partija"})).toBeVisible();
    await healthy(page);

    // Nova serija: the same two teams, ours first, at the settings with this serija's target and zvanja
    await page.getByRole("link", {name: /Nova serija/}).click();
    await expect(page).toHaveURL(new RegExp(`/blok/ekipe\\?korak=postavke&ekipa1=${ours.id}&ekipa2=${theirs.id}&do=31&zvanja=1$`));
    await expect(page.getByRole("radiogroup", {name: "Igra se do"}).getByRole("radio", {name: "31"})).toBeChecked();

    // Povijest: the first partija opens its own win screen, with the serija 1 : 0 as it stood after it
    await page.goto("/blok/povijest");
    await page.getByRole("link", {name: `${ours.name} · ${theirs.name}, 42 : 0, serija 1 : 0`}).click();
    await expect(page).toHaveURL(new RegExp(`/blok/partija/${first}$`));
    await expect(page.getByRole("heading", {name: `Pobjeda, ${ours.name}!`})).toBeAttached();
    await page.getByRole("tab", {name: "Ukupno"}).click();
    await expect(page.getByRole("tabpanel")).toHaveText(new RegExp(`${ours.name}.*42 boda.*1.*${theirs.name}.*0 bodova.*0`));
    await healthy(page);

    // Nova partija from there: Tko igra, Započni igru, the serija's third partija
    await page.getByRole("button", {name: "Nova partija"}).click();
    await expect(page.getByRole("heading", {name: "Tko igra ovu partiju?"})).toBeVisible();
    await page.getByRole("button", {name: "Započni igru"}).click();
    await expect(page).toHaveURL(new RegExp(`/blok/partija/(?!${first}$|${second}$)\\d+$`));
    const third = Number(page.url().split("/").pop());
    const games = await db.blokGame.findMany({where: {series_id: seriesId}, orderBy: {id: "asc"}});
    expect(games.map((g) => [g.id, g.winner])).toEqual([
      [first, 1],
      [second, 2],
      [third, null],
    ]);

    // a partija being played: the row opens its scorepad
    await page.getByRole("button", {name: "Upiši igru", exact: true}).click();
    await enterHand(page, {side: ours.name, points: "11"});
    await page.goto("/blok");
    await page.getByRole("link", {name: `${ours.name} · ${theirs.name}, 1 : 1, partija u tijeku 11 : 0`}).click();
    await expect(page).toHaveURL(new RegExp(`/blok/partija/${third}$`));
    await expect(page.getByRole("button", {name: "Upiši igru", exact: true})).toBeVisible();
    await healthy(page);
  } finally {
    await dropTeams(db, PREFIX);
  }
});

test("Podijeli rezultat nema boja ni Spremi sliku: Pošalji daje mobitelu samo sliku, a preglednik koji ne dijeli datoteke je preuzme", async ({as, api, db, world, healthy}) => {
  await dropTeams(db, PREFIX);
  try {
    const {a1, games} = await playedSerija(api, db, world, [true]);

    // a phone that shares files: what Pošalji hands to its sharing is kept for the test
    const page = await as(a1.username);
    await page.addInitScript(() => {
      const shared: unknown[] = [];
      Object.assign(window, {shared});
      Object.defineProperty(navigator, "canShare", {configurable: true, value: (d?: {files?: File[]}) => Boolean(d?.files?.length)});
      Object.defineProperty(navigator, "share", {
        configurable: true,
        value: async (d: {files?: File[]; title?: string; text?: string; url?: string}) => {
          shared.push({files: (d.files ?? []).map((f) => ({name: f.name, type: f.type, empty: f.size === 0})), title: d.title ?? null, text: d.text ?? null, url: d.url ?? null});
        },
      });
    });
    await page.goto(`/blok/partija/${games[0]}`);
    await page.getByRole("button", {name: "Podijeli"}).click();
    const sheet = page.getByRole("dialog", {name: "Podijeli rezultat"});
    // one look and no Spremi sliku: Pošalji (once the picture is drawn) and Poveznica
    await expect(sheet.getByRole("button", {name: "Poveznica"})).toBeVisible();
    await expect(sheet.getByRole("radiogroup")).toHaveCount(0);
    await expect(sheet.getByRole("button", {name: "Spremi sliku"})).toHaveCount(0);
    await sheet.getByRole("button", {name: "Pošalji"}).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as {shared: unknown[]}).shared)).toEqual([
      {files: [{name: "treseta-rezultat.png", type: "image/png", empty: false}], title: null, text: null, url: null},
    ]);
    await healthy(page);

    // a browser that can't share a file gets the picture as a download
    const other = await as(a1.username);
    await other.addInitScript(() => Object.defineProperty(navigator, "canShare", {configurable: true, value: undefined}));
    await other.goto(`/blok/partija/${games[0]}`);
    await other.getByRole("button", {name: "Podijeli"}).click();
    const download = other.waitForEvent("download");
    await other.getByRole("dialog", {name: "Podijeli rezultat"}).getByRole("button", {name: "Pošalji"}).click();
    expect((await download).suggestedFilename()).toBe("treseta-rezultat.png");
    await expect(other.getByText("Ovaj preglednik ne dijeli slike: slika je spremljena.")).toBeVisible();
  } finally {
    await dropTeams(db, PREFIX);
  }
});

// The win screen with a long team name (the user, 8.12.: "Dugo ime mora mu se malo font ipak smanjiti ovdje"; DECISIONS
// 135, 138): a name that doesn't fit beside its big number goes smaller, then tiny (on up to two lines), instead of
// wrapping onto two lines at the full 18 px; with room it is 18 px again. The user's own team, on the 390 px phone.
const LONG = "Dvajst do Grge Jankesa";
const SHORT = "Žir E2E";

// a side's name on the win screen: its font size, its lines and whether anything around it that clips (the step's "…"
// or line clamp, FitText's box) holds more than it shows
async function sideName(page: Page, name: string) {
  return page.getByRole("tabpanel").evaluate((panel, name) => {
    const leaf = Array.from(panel.querySelectorAll("*")).find((e) => e.children.length === 0 && e.textContent === name);
    if (!leaf) return null;
    const clips: HTMLElement[] = [];
    for (let e = leaf.parentElement, i = 0; e && i < 4; e = e.parentElement, i++) {
      const s = getComputedStyle(e);
      if (s.overflowX === "hidden" || s.overflowY === "hidden") clips.push(e);
    }
    const cut = clips.some((e) => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1);
    return {fontSize: parseFloat(getComputedStyle(leaf).fontSize), lines: leaf.getClientRects().length, cut};
  }, name);
}

test("ekran pobjede: dugo ime ekipe ide manjim slovima umjesto u dva retka pune veličine, a s mjesta (Ukupno) opet 18 px; kratko ostaje 18 px", async ({as, api, db, world, healthy}) => {
  const drop = () => db.team.deleteMany({where: {team_name: {in: [LONG, SHORT]}}});
  await drop();
  try {
    const {a1, games} = await playedSerija(api, db, world, [true], [LONG, SHORT]);
    const page = await as(a1.username);
    await page.goto(`/blok/partija/${games[0]}`);
    await expect(page.getByRole("heading", {name: `Pobjeda, ${LONG}!`})).toBeAttached();

    // Ova partija, beside 42 (Bela: 524, where the name fits at 72 %, 12.96 px): not at the full 18 px, but one line a
    // step smaller (85 % or 72 %), not cut
    await expect
      .poll(async () => {
        const n = await sideName(page, LONG);
        return n && {smaller: [15.3, 12.96].includes(n.fontSize), lines: n.lines, cut: n.cut};
      }, {message: "Ova partija: the long name beside 42"})
      .toEqual({smaller: true, lines: 1, cut: false});
    await expect.poll(() => sideName(page, SHORT), {message: "Ova partija: the short name"}).toEqual({fontSize: 18, lines: 1, cut: false});

    // Ukupno, beside the tally 1: the name has room, full size again
    await page.getByRole("tab", {name: "Ukupno"}).click();
    await expect(page.getByRole("tabpanel", {name: "Ukupno"})).toBeVisible();
    await expect.poll(() => sideName(page, LONG), {message: "Ukupno: the long name beside 1"}).toEqual({fontSize: 18, lines: 1, cut: false});
    await expect.poll(() => sideName(page, SHORT), {message: "Ukupno: the short name"}).toEqual({fontSize: 18, lines: 1, cut: false});
    await healthy(page);
  } finally {
    await drop();
  }
});
