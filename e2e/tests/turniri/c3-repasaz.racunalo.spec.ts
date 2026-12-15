// C3 · Švicarac + playoff with a repasaž on the computer (DECISIONS 168, 169; canvas Format turnira FD2, FD3, FD5), on
// the seeded "Kup s repasažem" (12 teams, 4 Swiss Kolos, playoff 4: after Kolo 2 the 4 last drop out of Glavna, 4
// more after Kolo 3, 3 after Kolo 4, so Glavna ends with 1 and Repasaž gives the playoff 3). Kolo 1 and 2 are played,
// Kolo 3 waits as a draft and one of the 4 that dropped has paid. What an organizer meets at the club: who dropped,
// the money taken for Repasaž (a team paying, a wrong team switched on and off again, a team paying only after Kolo 3
// went out), Kolo 3 published with the payers in it, and Poredak's Glavna and Repasaž with the line.
import type {Page} from "@playwright/test";
import {expect, test} from "../../helpers/c3";
import {koloTables, paidOf, restore, seatedIn, setRepechage, stageOf, standingsAfter} from "../../helpers/repasaz";

let paid = new Map<number, number>();

test.beforeEach(async ({db, world}) => {
  paid = await paidOf(db, world.tournaments.staged.id);
  expect(paid.size, "the seed has one team that paid for Repasaž").toBe(1);
});

test.afterEach(async ({admin, db, world}) => {
  await restore(admin, db, world.tournaments.staged.id, paid);
});

const prijave = (page: Page, id: number) => page.goto(`/turniri/${id}/upravljanje?view=prijave`);
const rowOf = (page: Page, team: string) => page.getByRole("listitem", {name: team, exact: true});
const toggle = (page: Page, team: string) => page.getByRole("switch", {name: `Repasaž: ${team}`});

test("Prijave nakon Kola 2: ispale su 4 zadnje po poretku, plaćeni repasaž stavlja ekipu u skicu Kola 3, krivo uključen se isključuje", async ({as, admin, db, world, healthy}) => {
  const id = world.tournaments.staged.id;
  // the test's own standings after Kolo 2: the last 4 dropped (nobody level with the 8th)
  const table = await standingsAfter(db, id, 2);
  expect(table).toHaveLength(12);
  expect([table[7].points, table[7].diff], "a tie at the line would need the head-to-head").not.toEqual([table[8].points, table[8].diff]);
  const dropped = table.slice(8);
  const glavna = table.slice(0, 8);
  const [payer] = Array.from(paid.keys());
  expect(dropped.map((r) => r.teamId), "the seeded payer is one of the 4 that dropped").toContain(payer);
  const unpaid = dropped.filter((r) => r.teamId !== payer);
  // Kolo 3's draft: Glavna's 8 and the payer
  expect(await seatedIn(db, id, 3)).toEqual([...glavna.map((r) => r.teamId), payer].sort((x, y) => x - y));

  const page = await as("admin");
  await prijave(page, id);
  const summary = page.getByRole("region", {name: "Kolo 2 je gotovo"});
  await expect(summary).toContainText(/Ispalo nakon Kola 2\s*4\s*Uključen repasaž\s*1\s*Ispali bez repasaža, ukupno\s*3/);
  await expect(page.getByText("Repasaž (10 € po ekipi) uključi kad ekipa plati.", {exact: false})).toBeVisible();
  for (const r of unpaid) {
    await expect(rowOf(page, r.name)).toContainText("Ispali nakon Kola 2");
    await expect(toggle(page, r.name)).toHaveAttribute("aria-checked", "false");
    await expect(toggle(page, r.name)).toBeEnabled();
  }
  await expect(rowOf(page, table.find((r) => r.teamId === payer)!.name)).toContainText("Repasaž od Kola 3");
  // a team still in Glavna has nothing to pay: its switch is off and greyed, and says when it works
  await expect(rowOf(page, glavna[0].name)).toContainText("Glavna");
  await expect(toggle(page, glavna[0].name)).toBeDisabled();
  await expect(toggle(page, glavna[0].name)).toHaveAttribute("title", "Repasaž se uključuje kad ekipa ispadne iz Glavne, kad svi stolovi kola završe.");

  // Ispali bez repasaža: the 3 who haven't paid, nobody else
  const filters = page.getByRole("radiogroup", {name: "Prikaz ekipa"});
  await filters.getByRole("radio", {name: /^Ispali bez repasaža/}).click();
  await expect(page.getByRole("switch", {name: /^Repasaž: /})).toHaveCount(3);
  for (const r of unpaid) await expect(toggle(page, r.name)).toBeVisible();

  // the second of them pays: it plays Kolo 3 in Repasaž, so the draft seats it (made again on the server)
  const [late, wrong] = unpaid;
  await toggle(page, late.name).click();
  await expect(toggle(page, late.name)).toHaveCount(0);
  await expect(summary).toContainText(/Uključen repasaž\s*2\s*Ispali bez repasaža, ukupno\s*2/);
  await expect.poll(() => seatedIn(db, id, 3)).toContain(late.teamId);
  // Repasaž has 2 teams now, so they meet at a table and Glavna's 8 play among themselves
  const tables = await koloTables(db, id, 3);
  const lateTable = tables.find((r) => r.team1_id === late.teamId || r.team2_id === late.teamId)!;
  expect([lateTable.team1_id, lateTable.team2_id].sort((x, y) => x - y)).toEqual([late.teamId, payer].sort((x, y) => x - y));

  // switched on for the wrong team at the bar: off again, and it is out of the draft
  await filters.getByRole("radio", {name: /^Sve/}).click();
  await toggle(page, wrong.name).click();
  await expect(toggle(page, wrong.name)).toHaveAttribute("aria-checked", "true");
  await expect.poll(() => seatedIn(db, id, 3)).toContain(wrong.teamId);
  await toggle(page, wrong.name).click();
  await expect(toggle(page, wrong.name)).toHaveAttribute("aria-checked", "false");
  await expect.poll(() => seatedIn(db, id, 3)).not.toContain(wrong.teamId);
  await expect(summary).toContainText(/Uključen repasaž\s*2\s*Ispali bez repasaža, ukupno\s*2/);
  await healthy(page);
});

test("Objavi Kolo 3: platiše igraju u Repasažu i prekidač im se zaključa; ekipa koja plati kasnije igra od Kola 4", async ({as, admin, db, world, healthy}) => {
  const id = world.tournaments.staged.id;
  const stage = await stageOf(admin, id);
  const [payer] = Array.from(paid.keys());
  const unpaid = stage.unpaid.map((u) => u.team_name);
  expect(unpaid).toHaveLength(3);
  const payerName = stage.glavna.find((r) => r.team_id === payer)!.team.team_name;

  const page = await as("admin");
  await page.goto(`/turniri/${id}/upravljanje`);
  await page.getByRole("button", {name: "Objavi kolo"}).click();
  await expect.poll(async () => (await koloTables(db, id, 3)).every((r) => r.status === "PUBLISHED")).toBeTruthy();
  // the drops are stored with Kolo 3: the 4 out of Glavna after Kolo 2, and the payer plays in Repasaž
  const stored = await db.tournamentTeam.findMany({where: {tournament_id: id, eliminated_kolo: 2}, select: {team_id: true}});
  expect(stored).toHaveLength(4);
  expect(await seatedIn(db, id, 3)).toContain(payer);

  await prijave(page, id);
  // the payer's switch is locked: it plays in Repasaž, and leaves the tournament only with Otišli
  await expect(toggle(page, payerName)).toHaveAttribute("aria-checked", "true");
  await expect(toggle(page, payerName)).toBeDisabled();
  await expect(toggle(page, payerName)).toHaveAttribute("title", "Repasaž je zaključan: ekipa igra u Repasažu od Kola 3. Iz turnira izlazi s Otišli.");
  // a team that pays now, with Kolo 3 already out, plays from Kolo 4; Kolo 3's tables don't change
  const late = unpaid[0];
  const lateId = stage.unpaid[0].team_id;
  const before = await seatedIn(db, id, 3);
  await toggle(page, late).click();
  await expect(rowOf(page, late)).toContainText("Repasaž od Kola 4");
  await expect(toggle(page, late)).toHaveAttribute("title", "Ekipa igra u Repasažu od Kola 4. Isključi dok to kolo nije objavljeno.");
  expect((await db.tournamentTeam.findUniqueOrThrow({where: {tournament_id_team_id: {tournament_id: id, team_id: lateId}}})).repechage_from).toBe(4);
  expect(await seatedIn(db, id, 3)).toEqual(before);
  await healthy(page);
  // back as seeded (afterEach): the late payment off, Kolo 3 deleted and drafted again
  await setRepechage(admin, id, lateId, false);
});

test("Poredak nakon Kola 2: Glavna s crvenom crtom iznad 4 ispale, Repasaž s platišom, i pravilo playoffa", async ({as, db, world, healthy}) => {
  const id = world.tournaments.staged.id;
  const table = await standingsAfter(db, id, 2);
  const [payer] = Array.from(paid.keys());
  const page = await as("admin");
  await page.goto(`/turniri/${id}/upravljanje?view=poredak`);
  const pills = page.getByRole("tablist", {name: "Glavna i Repasaž"});
  await expect(pills.getByRole("tab", {name: "Glavna 12"})).toHaveAttribute("aria-selected", "true");
  await expect(pills.getByRole("tab", {name: "Repasaž 1"})).toBeVisible();
  // the line sits between the 8th and the 9th: Kolo 2 is played to the end, so they are out (no "po trenutnom poretku")
  const rows = page.getByRole("row");
  const names = await rows.allInnerTexts();
  const line = names.findIndex((t) => /Ispali nakon Kola 2 · 4 ekipe/i.test(t));
  expect(line, "the red line is in Glavna").toBeGreaterThan(0);
  expect(names[line]).toMatch(/Nakon Kola 3 ispada 4\. Nakon Kola 4 ispada 3\./);
  expect(names[line]).not.toMatch(/Po trenutnom poretku/i);
  expect(names[line - 1]).toContain(table[7].name);
  expect(names[line + 1]).toContain(table[8].name);
  await expect(page.getByText("U playoff 4 idu 1 iz Glavne i 3 iz Repasaža.", {exact: false})).toBeVisible();

  await pills.getByRole("tab", {name: "Repasaž 1"}).click();
  await expect(pills.getByRole("tab", {name: "Repasaž 1"})).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("row").filter({hasText: table.find((r) => r.teamId === payer)!.name})).toHaveCount(1);
  await healthy(page);
});
