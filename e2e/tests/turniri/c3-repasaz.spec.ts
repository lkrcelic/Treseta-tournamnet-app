// C3 · Švicarac + playoff with a repasaž on the organizer's phone (DECISIONS 168, 169; canvas Format turnira FD1, FD5),
// on the seeded "Kup s repasažem" (12 teams, 4 Swiss Kolos, playoff 4; Kolo 1 and 2 played, Kolo 3 waits as a draft,
// one of the 4 that dropped after Kolo 2 has paid). Kola says how many drop after each Kolo and what the playoff's
// rounds play; in Prijave the organizer takes a team's money and switches its Repasaž on, and the Kolo 3 draft seats it.
import {expect, test} from "../../helpers/c3";
import {paidOf, restore, seatedIn, stageOf} from "../../helpers/repasaz";

let paid = new Map<number, number>();

test.beforeEach(async ({db, world}) => {
  paid = await paidOf(db, world.tournaments.staged.id);
  expect(paid.size, "the seed has one team that paid for Repasaž").toBe(1);
});

test.afterEach(async ({admin, db, world}) => {
  await restore(admin, db, world.tournaments.staged.id, paid);
});

test("Mobitel · Kola: nakon Kola 2 ispalo 4, Kolo 3 čeka kao skica i ispada 4, Kolo 4 ostavlja 1 u Glavnoj, pa 1/2 finala i Finale", async ({as, world, healthy}) => {
  const id = world.tournaments.staged.id;
  const page = await as("admin");
  await page.goto(`/turniri/${id}/upravljanje`);
  const kola = page.getByRole("list", {name: "Kola turnira"});
  const kolo = (name: RegExp) => kola.getByRole("listitem").filter({has: page.getByRole("button", {name})});
  // a Kolo not made yet opens nothing: its row is text only
  const waiting = (name: string) => kola.getByRole("listitem").filter({hasText: new RegExp(`^${name}.*Čeka$`)});
  await expect(kolo(/^Kolo 1, odigrano$/)).toContainText("6 stolova");
  await expect(kolo(/^Kolo 2, odigrano$/)).toContainText(/6 stolova.*ispalo 4/);
  // Kolo 3: 8 of Glavna and the one that paid, 5 tables with the lone Repasaž team's bye
  await expect(kolo(/^Kolo 3, skica$/)).toContainText(/5 stolova.*ispada 4/);
  await expect(waiting("Kolo 4")).toContainText(/ispada 3 · u Glavnoj ostaje 1/);
  await expect(waiting("1/2 finala")).toContainText("2 stola · do 2 pobjede");
  await expect(waiting("Finale")).toContainText("Finale i za 3. mjesto · do 2 pobjede i 1 partija");
  await expect(page.getByText("Nakon svakog kola od 2. ispadaju zadnji iz Glavne. Playoff se slaže kad završi Kolo 4.", {exact: false})).toBeVisible();
  await healthy(page);
});

test("Mobitel · Prijave: ekipa plati repasaž, prekidač je stavlja u skicu Kola 3; Ispali bez repasaža broji tko nije platio", async ({as, admin, db, world, healthy}) => {
  const id = world.tournaments.staged.id;
  const stage = await stageOf(admin, id);
  expect(stage.unpaid).toHaveLength(3);
  const [first] = stage.unpaid;
  const [payer] = Array.from(paid.keys());

  const page = await as("admin");
  await page.goto(`/turniri/${id}/upravljanje?view=prijave`);
  await expect(page.getByText("Repasaž (10 € po ekipi) uključi kad ekipa plati.", {exact: false})).toBeVisible();
  const filter = page.getByRole("tablist", {name: "Prikaz ekipa"});
  await filter.getByRole("tab", {name: "Ispali bez repasaža 3"}).click();
  await expect(page.getByRole("switch", {name: /^Repasaž: /})).toHaveCount(3);
  for (const u of stage.unpaid) await expect(page.getByRole("listitem", {name: u.team_name, exact: true})).toContainText("Ispali nakon Kola 2");

  // the first pays: it leaves the list of those who haven't, and Kolo 3's draft seats it
  await page.getByRole("switch", {name: `Repasaž: ${first.team_name}`}).click();
  await expect(filter.getByRole("tab", {name: "Ispali bez repasaža 2"})).toBeVisible();
  await expect(page.getByRole("switch", {name: /^Repasaž: /})).toHaveCount(2);
  await expect.poll(() => seatedIn(db, id, 3)).toContain(first.team_id);

  // all of them: its line says from when it plays; switched off again it is out of the draft
  await filter.getByRole("tab", {name: /^Sve/}).click();
  await expect(page.getByRole("listitem", {name: first.team_name, exact: true})).toContainText("Repasaž od Kola 3");
  await page.getByRole("switch", {name: `Repasaž: ${first.team_name}`}).click();
  await expect(page.getByRole("switch", {name: `Repasaž: ${first.team_name}`})).toHaveAttribute("aria-checked", "false");
  await expect.poll(() => seatedIn(db, id, 3)).not.toContain(first.team_id);

  // the lone Repasaž team has nobody of its own to play: Skica Kola 3 gives it the bye
  await page.goto(`/turniri/${id}/upravljanje`);
  await page.getByRole("button", {name: "Kolo 3, skica"}).click();
  await expect(page.getByRole("heading", {name: "Skica kola"})).toBeVisible();
  const payerName = stage.glavna.find((r) => r.team_id === payer)!.team.team_name;
  await expect(page.getByRole("listitem").filter({hasText: payerName})).toContainText("Slobodna runda");
  await healthy(page);
});
