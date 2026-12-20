// Tko miješa (dizajn B, korisnik 19.12., DECISIONS 180): smjer miješanja se bira u postavkama nove serije, prvi miješač
// je nasumičan, mali stol na bodovniku pokazuje tko miješa i tko je sljedeći, dodir na njega otvara Tko miješa? (mjesto
// za stolom i klizač Udesno · Ulijevo), a nova partija počinje igračem pobjedničke ekipe koji je sljedeći u krugu. U
// Ekipama mobitel druge strane vidi stol okrenut (njegova ekipa su Ja i Partner), a promjena s jednog mobitela vidi se
// na drugom. Ekipe su testove vlastite i nestaju poslije njega.
import {expect, test} from "../../helpers/fixtures";
import {blokPlayers, blokTeam, dropTeams, enterHand, handRow} from "../../helpers/blok";

const SEATS = ["Ja", "Lijevi protivnik", "Partner", "Desni protivnik"];
// udesno Ja → Desni → Partner → Lijevi, ulijevo obrnuto
const next = (seat: string, dir: 1 | -1) => SEATS[(SEATS.indexOf(seat) + (dir === 1 ? 3 : 1)) % 4];
const mapName = (seat: string, dir: 1 | -1) => `Miješa ${seat}, zatim ${next(seat, dir)}. Promijeni`;
const PREFIX = "Blok e2e Miješa ";

test("gost bira smjer miješanja, stol na bodovniku pokazuje miješača i sljedećeg, Tko miješa ga mijenja, novu partiju miješa pobjednik, a Nova serija zadrži smjer", async ({as, healthy}) => {
  const page = await as("guest");
  await page.goto("/blok/mi-vi/nova");
  await page.getByRole("radiogroup", {name: "Igra se do"}).getByRole("radio", {name: "31"}).click();
  const smjer = page.getByRole("radiogroup", {name: "Smjer miješanja"});
  await smjer.getByRole("radio", {name: "Ulijevo"}).click();
  await expect(smjer.getByRole("radio", {name: "Ulijevo"})).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText("Prvi miješa nasumično", {exact: true})).toBeVisible();
  await page.getByRole("button", {name: "Kreni"}).click();
  await expect(page).toHaveURL(/\/blok\/mi-vi$/);
  await healthy(page);

  // the table between the boards and the hands: a random dealer, and after them the next one ulijevo
  const map = page.getByTestId("dealer-map");
  await expect(map).toHaveAccessibleName(/^Miješa (Ja|Lijevi protivnik|Partner|Desni protivnik), zatim /);
  const first = (await map.getAttribute("aria-label"))!.match(/^Miješa (.+?), zatim/)![1];
  await expect(map).toHaveAccessibleName(mapName(first, -1));

  // a hand passes the deal on
  await page.getByRole("button", {name: "Upiši igru", exact: true}).click();
  await enterHand(page, {custom: {Mi: "20"}});
  await expect(handRow(page, 1)).toBeVisible();
  const second = next(first, -1);
  await expect(map).toHaveAccessibleName(mapName(second, -1));

  // Tko miješa?: the round table with the dealer picked; Smjer miješanja (the same two fields as before the serija) turns the arrow on the table both ways; Partner saved, ulijevo
  await map.click();
  await expect(page).toHaveURL(/\/blok\/mi-vi\/mijesa$/);
  const table = page.getByRole("radiogroup", {name: "Mjesto za stolom"});
  await expect(table.getByRole("radio", {name: second})).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("deal-arrow")).toHaveAttribute("data-dir", "-1");
  await healthy(page);
  await table.getByRole("radio", {name: "Partner"}).click();
  const smjerHere = page.getByRole("radiogroup", {name: "Smjer miješanja"});
  await expect(smjerHere.getByRole("radio", {name: "Ulijevo"})).toHaveAttribute("aria-checked", "true");
  await smjerHere.getByRole("radio", {name: "Udesno"}).click();
  await expect(smjerHere.getByRole("radio", {name: "Udesno"})).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("deal-arrow")).toHaveAttribute("data-dir", "1");
  await smjerHere.getByRole("radio", {name: "Ulijevo"}).click();
  await expect(smjerHere.getByRole("radio", {name: "Ulijevo"})).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("deal-arrow")).toHaveAttribute("data-dir", "-1");
  await page.getByRole("button", {name: "Spremi"}).click();
  await expect(page).toHaveURL(/\/blok\/mi-vi$/);
  await expect(map).toHaveAccessibleName(mapName("Partner", -1));

  // Partner deals the hand that ends the partija for Mi; Desni (Vi) would be next ulijevo, so the new partija is Ja's
  await page.getByRole("button", {name: "Upiši igru", exact: true}).click();
  await enterHand(page, {side: "Mi", points: "11", zvanja: [4]});
  await page.getByRole("button", {name: "Završi partiju"}).click();
  await expect(page.getByRole("heading", {name: "Pobjeda, Mi!"})).toBeAttached();
  // Nova serija keeps the serija's direction
  await expect(page.getByRole("link", {name: "Nova serija"})).toHaveAttribute("href", "/blok/mi-vi/nova?do=31&zvanja=1&smjer=-1");
  await page.getByRole("button", {name: "Nova partija"}).click();
  await expect(page.getByText("Još nema upisanih igara")).toBeVisible();
  await expect(map).toHaveAccessibleName(mapName("Ja", -1));
  await healthy(page);

  await page.goto("/blok/mi-vi/nova?do=31&zvanja=1&smjer=-1");
  await expect(page.getByRole("radiogroup", {name: "Smjer miješanja"}).getByRole("radio", {name: "Ulijevo"})).toHaveAttribute("aria-checked", "true");
});

test("ekipe: smjer iz postavki, mobitel druge ekipe vidi stol okrenut, njegova promjena miješača vidi se na prvom mobitelu i ide dalje s igrom", async ({as, db, world, healthy}) => {
  await dropTeams(db, PREFIX);
  const [a1, a2, b1, b2] = blokPlayers(world, 20, 4);
  const ours = await blokTeam(db, `${PREFIX}Asovi`, [a1.id, a2.id]);
  const theirs = await blokTeam(db, `${PREFIX}Baje`, [b1.id, b2.id]);
  try {
    const page = await as(a1.username);
    await page.goto("/blok/nova");
    await page.getByRole("link", {name: /Ekipe iz aplikacije/}).click();
    await expect(page).toHaveURL(/korak=protivnik/);
    await page.getByRole("button", {name: new RegExp(`^${theirs.name}`)}).click();
    await page.getByRole("button", {name: "Kreni"}).click();
    // Postavke: 31 and ulijevo, the round under it
    await page.getByRole("radiogroup", {name: "Igra se do"}).getByRole("radio", {name: "31"}).click();
    await page.getByRole("radiogroup", {name: "Smjer miješanja"}).getByRole("radio", {name: "Ulijevo"}).click();
    await expect(page).toHaveURL(/smjer=-1/);
    await expect(page.getByText("Prvi miješa nasumično", {exact: true})).toBeVisible();
    await page.getByRole("button", {name: "Dalje"}).click();
    await expect(page.getByRole("heading", {name: "Tko igra ovu partiju?"})).toBeVisible();
    await page.getByRole("button", {name: "Započni igru"}).click();
    await expect(page).toHaveURL(/\/blok\/partija\/\d+$/);
    const gameId = Number(page.url().split("/").pop());
    await healthy(page);

    const game = await db.blokGame.findUniqueOrThrow({where: {id: gameId}, include: {series: true}});
    expect(game.series.deal_dir).toBe(-1);
    expect(game.dealer).not.toBeNull();
    const dealer = game.dealer!;
    // our phone (side 1) sees the table as it is kept; theirs turned by one seat, so their team is Ja and Partner
    const map = page.getByTestId("dealer-map");
    await expect(map).toHaveAccessibleName(mapName(SEATS[dealer], -1));
    const them = await as(b1.username);
    await them.goto(`/blok/partija/${gameId}`);
    const theirMap = them.getByTestId("dealer-map");
    await expect(theirMap).toHaveAccessibleName(mapName(SEATS[(dealer + 3) % 4], -1));

    // their phone: Tko miješa? → Ja (b1 themself) deals the next hand
    await theirMap.click();
    await expect(them).toHaveURL(new RegExp(`/blok/partija/${gameId}/mijesa$`));
    await them.getByRole("radiogroup", {name: "Mjesto za stolom"}).getByRole("radio", {name: "Ja"}).click();
    await them.getByRole("button", {name: "Spremi"}).click();
    await expect(them).toHaveURL(new RegExp(`/blok/partija/${gameId}$`));
    await expect(theirMap).toHaveAccessibleName(mapName("Ja", -1));
    await healthy(them);
    // kept as side 1 sees the table: seat 1, Lijevi protivnik on our phone
    expect((await db.blokGame.findUniqueOrThrow({where: {id: gameId}})).dealer).toBe(1);
    await page.reload();
    await expect(map).toHaveAccessibleName(mapName("Lijevi protivnik", -1));

    // a hand from our phone: dealt by them, the deal goes on to our Partner (ulijevo)
    await page.getByRole("button", {name: "Upiši igru", exact: true}).click();
    await enterHand(page, {side: ours.name, points: "11", zvanja: [4]});
    await expect(handRow(page, 1)).toBeVisible();
    await expect(map).toHaveAccessibleName(mapName("Partner", -1));
    expect((await db.blokHand.findFirstOrThrow({where: {game_id: gameId}})).dealer).toBe(1);
  } finally {
    await dropTeams(db, PREFIX);
  }
});
