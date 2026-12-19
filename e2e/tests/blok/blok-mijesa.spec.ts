// Tko miješa (dizajn B, korisnik 19.12.): smjer miješanja se bira u postavkama nove serije, prvi miješač je nasumičan,
// mali stol na bodovniku pokazuje tko miješa i tko je sljedeći, dodir na njega otvara Tko miješa? (mjesto za stolom i
// klizač Udesno · Ulijevo), a nova partija počinje igračem pobjedničke ekipe koji je sljedeći u krugu.
import {expect, test} from "../../helpers/fixtures";
import {enterHand, handRow} from "../../helpers/blok";

const SEATS = ["Ja", "Lijevi protivnik", "Partner", "Desni protivnik"];
// udesno Ja → Desni → Partner → Lijevi, ulijevo obrnuto
const next = (seat: string, dir: 1 | -1) => SEATS[(SEATS.indexOf(seat) + (dir === 1 ? 3 : 1)) % 4];

test("gost bira smjer miješanja, stol na bodovniku pokazuje miješača i sljedećeg, Tko miješa ga mijenja, a novu partiju miješa pobjednik", async ({as, healthy}) => {
  const page = await as("guest");
  await page.goto("/blok/mi-vi/nova");
  await page.getByRole("radiogroup", {name: "Igra se do"}).getByRole("radio", {name: "31"}).click();
  const smjer = page.getByRole("radiogroup", {name: "Smjer miješanja"});
  await smjer.getByRole("radio", {name: "Ulijevo"}).click();
  await expect(smjer.getByRole("radio", {name: "Ulijevo"})).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText("Prvi miješa nasumično, zatim Ja → Lijevi → Partner → Desni")).toBeVisible();
  await page.getByRole("button", {name: "Kreni"}).click();
  await expect(page).toHaveURL(/\/blok\/mi-vi$/);
  await healthy(page);

  // the table between the boards and the hands: a random dealer, and after them the next one ulijevo
  const map = page.getByTestId("dealer-map");
  await expect(map).toHaveAccessibleName(/^Miješa (Ja|Lijevi protivnik|Partner|Desni protivnik), zatim /);
  const first = (await map.getAttribute("aria-label"))!.match(/^Miješa (.+?), zatim/)![1];
  await expect(map).toHaveAccessibleName(`Miješa ${first}, zatim ${next(first, -1)}. Promijeni`);

  // a hand passes the deal on
  await page.getByRole("button", {name: "Upiši igru", exact: true}).click();
  await enterHand(page, {custom: {Mi: "20"}});
  await expect(handRow(page, 1)).toBeVisible();
  const second = next(first, -1);
  await expect(map).toHaveAccessibleName(`Miješa ${second}, zatim ${next(second, -1)}. Promijeni`);

  // Tko miješa?: the round table with the dealer picked, the slider at the bottom; Partner and Udesno saved
  await map.click();
  await expect(page).toHaveURL(/\/blok\/mi-vi\/mijesa$/);
  const table = page.getByRole("radiogroup", {name: "Mjesto za stolom"});
  await expect(table.getByRole("radio", {name: second})).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("deal-order")).toHaveText("Ja → Lijevi → Partner → Desni");
  await healthy(page);
  await table.getByRole("radio", {name: "Partner"}).click();
  const slider = page.getByRole("switch", {name: "Miješanje ulijevo"});
  await expect(slider).toHaveAttribute("aria-checked", "true");
  await slider.click();
  await expect(slider).toHaveAttribute("aria-checked", "false");
  await expect(page.getByTestId("deal-order")).toHaveText("Ja → Desni → Partner → Lijevi");
  await page.getByRole("button", {name: "Spremi"}).click();
  await expect(page).toHaveURL(/\/blok\/mi-vi$/);
  await expect(map).toHaveAccessibleName("Miješa Partner, zatim Lijevi protivnik. Promijeni");

  // Partner deals the hand that ends the partija for Mi; Lijevi (Vi) would be next, so the new partija is Ja's
  await page.getByRole("button", {name: "Upiši igru", exact: true}).click();
  await enterHand(page, {side: "Mi", points: "11", zvanja: [4]});
  await page.getByRole("button", {name: "Završi partiju"}).click();
  await expect(page.getByRole("heading", {name: "Pobjeda, Mi!"})).toBeAttached();
  await page.getByRole("button", {name: "Nova partija"}).click();
  await expect(page.getByText("Još nema upisanih igara")).toBeVisible();
  await expect(map).toHaveAccessibleName("Miješa Ja, zatim Desni protivnik. Promijeni");
  await healthy(page);

  // Nova serija keeps the direction it was dealt in (udesno now, the default, so none in the address)
  const saved = await page.evaluate(() => JSON.parse(window.localStorage.getItem("blok-mi-vi") ?? "{}").dealDir);
  expect(saved).toBe(1);
});
