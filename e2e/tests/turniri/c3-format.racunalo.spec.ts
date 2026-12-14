// C3 · Format turnira on the computer (DECISIONS 157 and 158, the canvas page Format turnira, FA1): Novi turnir picks
// Švicarac + playoff, playoff 8 with a repasaž and its price, the games of each playoff round; Prijave Cijeli turnir and
// Automatska kola go grey where the format doesn't allow them; a trip to Švicarac and back keeps the playoff; a
// playoff bigger than Najveći broj ekipa is refused at that field; Trajanje turnira and Kako će teći follow the fields;
// with a repasaž each Kolo that drops teams shows the estimated chance for the playoff of a team that drops then and
// buys (DECISIONS 161); the tournament is stored with its format, and Podaci shows it and saves a change of the games. Once Kolo 1 is out
// the format, the playoff's size and the repasaž are locked and the games still change.
import {day, expect, makeReady, pickTeams, publishNextKolo, removeTournament, test} from "../../helpers/c3";

// the lock in DECISIONS 157's and 158's words; the limit's text for 157's rule (Najveći broj ekipa at least the playoff's size)
const LOCKED = "Turnir je počeo: format, playoff i repasaž se više ne mijenjaju.";
const LIMIT_BELOW_8 = "Najveći broj ekipa je najmanje 8, koliko ih ide u playoff.";
import type {Page} from "@playwright/test";

// the games of a playoff round, as its stepper shows them
const games = (page: Page, round: string) => page.getByRole("group", {name: round}).locator("output");

test("Novi turnir sa Švicarac + playoff: playoff 8 s repasažom, partije po rundi, Trajanje turnira i Kako će teći, a Podaci spremaju promjenu partija", async ({as, db, admin, tournaments, healthy}) => {
  // the fixture removes a "C3 · " tournament a run that died here left behind
  void tournaments;
  const name = "C3 · Turnir s playoffom";
  const page = await as("admin");
  await page.goto("/turniri/novi");
  await page.getByRole("textbox", {name: "Naziv turnira"}).fill(name);
  await page.getByRole("textbox", {name: "Datum"}).fill(day(20));
  await page.getByRole("textbox", {name: "Telefon organizatora *"}).fill("+385 91 000 0001");
  await page.getByRole("spinbutton", {name: "Broj kola"}).fill("6");
  await page.getByRole("spinbutton", {name: "Najveći broj ekipa"}).fill("24");

  const formats = page.getByRole("radiogroup", {name: "Format turnira"});
  const swiss = formats.getByRole("radio", {name: /^Švicarac (?!\+)/});
  const playoff = formats.getByRole("radio", {name: /^Švicarac \+ playoff/});
  const signups = page.getByRole("radiogroup", {name: "Prijave"});
  const kola = page.getByRole("radiogroup", {name: "Iduća kola"});
  const preview = page.getByRole("region", {name: "Kako će teći"});
  // a plain Švicarac: everything allowed, no playoff and no preview; the other two formats come later
  await expect(swiss).toBeChecked();
  await expect(formats.getByRole("radio", {name: /^Grupe \+ playoff .* Uskoro$/})).toBeDisabled();
  await expect(formats.getByRole("radio", {name: /^Playoff .* Uskoro$/})).toBeDisabled();
  await expect(page.getByRole("radiogroup", {name: "Ekipa u playoffu"})).toHaveCount(0);
  await expect(preview).toHaveCount(0);
  await signups.getByRole("radio", {name: "Cijeli turnir"}).click();
  await kola.getByRole("radio", {name: "Automatski"}).click();
  await expect(signups.getByRole("radio", {name: "Cijeli turnir"})).toBeChecked();
  await expect(kola.getByRole("radio", {name: "Automatski"})).toBeChecked();

  // Švicarac + playoff switches both off and greys them: sign-ups close at the start, a repasaž needs the admin
  await playoff.click();
  await expect(playoff).toBeChecked();
  await expect(signups.getByRole("radio", {name: "Do početka"})).toBeChecked();
  await expect(signups.getByRole("radio", {name: "Cijeli turnir"})).toBeDisabled();
  await expect(kola.getByRole("radio", {name: "Objavljujem ja"})).toBeChecked();
  await expect(kola.getByRole("radio", {name: "Automatski"})).toBeDisabled();
  await expect(page.getByText("Cijeli turnir samo za obični Švicarac. U vrijeme početka prijave se zatvaraju.")).toBeVisible();
  await expect(page.getByText("S repasažom kola objavljuješ ti, da stigneš naplatiti repasaž. Playoff ide sam.")).toBeVisible();

  // playoff 16 with a repasaž at first; 8 keeps the games from the final back (1/4 and 1/2 finala of 3, finale of 5)
  const size = page.getByRole("radiogroup", {name: "Ekipa u playoffu"});
  await expect(size.getByRole("radio", {name: "16"})).toBeChecked();
  await size.getByRole("radio", {name: "8"}).click();
  await expect(page.getByText("2 iz Glavne besplatno, 6 iz Repasaža.")).toBeVisible();
  await expect(page.getByRole("group", {name: "1/8 finala"})).toHaveCount(0);
  for (const [round, n] of [["1/4 finala", "3"], ["1/2 finala", "3"], ["Za 3. mjesto", "3"], ["Finale", "5"]]) await expect(games(page, round)).toHaveText(n);
  await page.getByRole("button", {name: "Povećaj: Finale"}).click();
  await expect(games(page, "Finale")).toHaveText("7");
  await expect(page.getByText("do 4 pobjede")).toBeVisible();
  // 9 is the most
  await page.getByRole("button", {name: "Povećaj: Finale"}).click();
  await expect(page.getByRole("button", {name: "Povećaj: Finale"})).toBeDisabled();
  await page.getByRole("button", {name: "Smanji: Finale"}).click();
  await expect(games(page, "Finale")).toHaveText("7");

  // to Švicarac and back: Cijeli turnir is free again on the way, and the playoff comes back as it was picked
  await swiss.click();
  await expect(size).toHaveCount(0);
  await expect(signups.getByRole("radio", {name: "Cijeli turnir"})).toBeEnabled();
  await playoff.click();
  await expect(size.getByRole("radio", {name: "8"})).toBeChecked();
  await expect(games(page, "Finale")).toHaveText("7");

  // a playoff of 8 needs room for 8 teams: Kreiraj turnir stays on the form with the error at Najveći broj ekipa
  const limit = page.getByRole("spinbutton", {name: "Najveći broj ekipa"});
  await limit.fill("6");
  await page.getByRole("button", {name: "Kreiraj turnir"}).click();
  // the note beside Kreiraj turnir comes only with the press
  // (Next's route announcer is an empty alert of its own)
  await expect(page.getByRole("alert").filter({hasText: /./})).toHaveText(LIMIT_BELOW_8);
  await expect(limit).toHaveAccessibleDescription(LIMIT_BELOW_8);
  await expect(page).toHaveURL(/\/turniri\/novi$/);
  expect(await db.tournament.count({where: {tournament_name: name}})).toBe(0);
  await limit.fill("24");
  await expect(limit).not.toHaveAttribute("aria-invalid", "true");
  const fee = page.getByRole("spinbutton", {name: "Cijena repasaža · € po ekipi"});
  await expect(fee).toHaveValue("10");
  await fee.fill("15");

  // Trajanje turnira: 6 Kolos of 2 games of 45 min (Treseta's Vrijeme partije; Bela's 35); 6 Kolos and 3 playoff rounds have 8 breaks of 5 min between them;
  // the playoff is 2 or 3 games in 1/4 and 1/2 finala, and the final's 4 to 7 (Za 3. mjesto is played beside it)
  const duration = page.getByRole("region", {name: "Trajanje turnira"});
  await expect(duration.getByText("6 kola × 2 partije × 45 min")).toBeVisible();
  await expect(duration.getByText("9 h", {exact: true})).toBeVisible();
  await expect(duration.getByText(/^1\/4, 1\/2 i finale: 8 do 13 partija, prosječno \d+$/)).toBeVisible();
  await expect(duration.getByText("8 × 5 min između kola")).toBeVisible();
  await expect(duration.getByText("40 min", {exact: true})).toBeVisible();
  await expect(duration.getByText(/^Početak 10:00, kraj oko \d{1,2}:\d{2}$/)).toBeVisible();

  // Kako će teći for Najveći broj ekipa, 24: nobody drops after Kolo 1, then 22 drop in even numbers, the bigger first,
  // so that a quarter of the playoff (2) is left in Glavna after Kolo 6. Every Kolo that drops teams has a chance for
  // the playoff of a team that drops then and buys (DECISIONS 161); Kolo 1 and Kraj have none.
  await expect(preview.getByRole("textbox", {name: "Ekipa na turniru"})).toHaveValue("24");
  const rows = preview.getByRole("table", {name: "Glavna po kolima"}).getByRole("row");
  await expect(rows.first().getByRole("columnheader")).toHaveText(["Glavna · igra u kolu", "ispada", "u playoff"]);
  const chance = /^(\d{1,3}|<1|>99) %$/;
  const expected: [string, string, string, string | RegExp][] = [
    ["Kolo 1", "24", "", ""],
    ["Kolo 2", "24", "−6", chance],
    ["Kolo 3", "18", "−4", chance],
    ["Kolo 4", "14", "−4", chance],
    ["Kolo 5", "10", "−4", chance],
    ["Kolo 6", "6", "−4", chance],
    ["Kraj", "2", "", ""],
  ];
  await expect(rows).toHaveCount(expected.length + 1);
  for (const [i, [kolo, playing, drops, odds]] of expected.entries()) {
    await expect(rows.nth(i + 1).getByRole("rowheader")).toHaveText(kolo);
    await expect(rows.nth(i + 1).getByRole("cell")).toHaveText([playing, drops, odds]);
  }
  // a team that drops later carries more points into Repasaž, so its chance is better
  const percent = async (row: number) => Number((await rows.nth(row).getByRole("cell").nth(2).textContent())!.replace(/[^\d]/g, ""));
  expect(await percent(6)).toBeGreaterThan(await percent(2));
  // the column follows Ekipa na turniru: with 48 teams twice as many buy for the same 6 places of Repasaž, so a team
  // that drops after Kolo 2 has a smaller chance; back to 24 gives the same number again (fixed seed)
  const teams = preview.getByRole("textbox", {name: "Ekipa na turniru"});
  const at24 = await percent(2);
  await teams.fill("48");
  await expect(rows.nth(2).getByRole("cell").nth(1)).toHaveText("−10");
  expect(await percent(2)).toBeLessThan(at24);
  await teams.fill("24");
  await expect(rows.nth(2).getByRole("cell").nth(1)).toHaveText("−6");
  expect(await percent(2)).toBe(at24);
  await expect(preview.getByText(/^U playoff: procjena šanse da ekipa koja ispadne nakon tog kola i plati repasaž uđe u playoff, ako repasaž kupi pola ispalih/)).toBeVisible();
  await expect(preview.getByText("2 iz Glavne", {exact: true})).toBeVisible();
  await expect(preview.getByText("6 iz Repasaža", {exact: true})).toBeVisible();
  await expect(preview.getByText(/^Iz Glavne ispada 22 ekipe, .* \(15 € po ekipi\)/)).toBeVisible();

  // without a repasaž nobody drops, Automatski is back, the price waits; then the repasaž again
  const repechage = page.getByRole("radiogroup", {name: "Repasaž"});
  await repechage.getByRole("radio", {name: "Ne"}).click();
  await expect(preview.getByText("Nitko ne ispada. Nakon 6 kola prvih 8 po poretku ide u playoff.")).toBeVisible();
  await expect(page.getByText("Prvih 8 po poretku nakon zadnjeg kola.")).toBeVisible();
  await expect(fee).toBeDisabled();
  await expect(kola.getByRole("radio", {name: "Automatski"})).toBeEnabled();
  await expect(signups.getByRole("radio", {name: "Cijeli turnir"})).toBeDisabled();
  await repechage.getByRole("radio", {name: "Da"}).click();
  await expect(fee).toHaveValue("15");
  await expect(kola.getByRole("radio", {name: "Automatski"})).toBeDisabled();

  await page.getByRole("button", {name: "Kreiraj turnir"}).click();
  await expect(page).toHaveURL(/\/turniri\/\d+\/upravljanje\?view=prijave$/);
  const id = Number(new URL(page.url()).pathname.split("/")[2]);
  try {
    const t = await db.tournament.findUniqueOrThrow({where: {tournament_id: id}});
    expect([t.tournament_name, t.rounds, t.max_teams, t.open_signups, t.auto_publish]).toEqual([name, 6, 24, false, false]);
    expect([t.format, t.playoff_size, t.repechage, t.repechage_fee, t.playoff_best_of, t.third_place_best_of]).toEqual(["SWISS_PLAYOFF", 8, true, 15, [3, 3, 7], 3]);

    // Podaci: the same format, and a change of the final's games is saved
    await page.goto(`/turniri/${id}/upravljanje?view=podaci`);
    await expect(playoff).toBeChecked();
    await expect(size.getByRole("radio", {name: "8"})).toBeChecked();
    await expect(fee).toHaveValue("15");
    await expect(games(page, "Finale")).toHaveText("7");
    await expect(preview.getByRole("textbox", {name: "Ekipa na turniru"})).toHaveValue("24");
    await page.getByRole("button", {name: "Smanji: Finale"}).click();
    await page.getByRole("button", {name: "Spremi promjene"}).click();
    await expect(page.getByText("Promjene su spremljene.")).toBeVisible();
    expect((await db.tournament.findUniqueOrThrow({where: {tournament_id: id}})).playoff_best_of).toEqual([3, 3, 5]);
    await healthy(page);
  } finally {
    await removeTournament(db, admin, id);
  }
});

// Kolo 1 of Švicarac + playoff isn't made yet (phase 1), so the lock after a real Kolo 1 is seen on a Švicarac
test("nakon Kola 1 format ostaje: kartice formata su zaključane, a ostali Podaci se i dalje spremaju", async ({as, db, admin, tournaments, healthy}) => {
  const teams = await pickTeams(db, 4);
  const {id} = await makeReady(tournaments.make, admin, teams, {name: "Počeo švicarac"});
  await publishNextKolo(admin, id);
  expect((await db.tournament.findUniqueOrThrow({where: {tournament_id: id}})).started_at).not.toBeNull();

  const page = await as("admin");
  await page.goto(`/turniri/${id}/upravljanje?view=podaci`);
  const formats = page.getByRole("radiogroup", {name: "Format turnira"});
  await expect(formats.getByRole("radio", {name: /^Švicarac (?!\+)/})).toBeChecked();
  await expect(formats.getByRole("radio", {name: /^Švicarac \+ playoff/})).toBeDisabled();
  await expect(page.getByText(LOCKED)).toBeVisible();
  await expect(page.getByText(/^Turnir je počeo: sve se može mijenjati osim datuma i formata\./)).toBeVisible();

  // the rest still saves
  await page.getByRole("spinbutton", {name: "Vrijeme partije · min"}).fill("40");
  await page.getByRole("button", {name: "Spremi promjene"}).click();
  await expect(page.getByText("Promjene su spremljene.")).toBeVisible();
  const t = await db.tournament.findUniqueOrThrow({where: {tournament_id: id}});
  expect([t.format, t.game_minutes]).toEqual(["SWISS", 40]);
  await healthy(page);
});

// a Švicarac + playoff that started: its start is set in the database, as Složi Kolo 1 refuses it until phase 2
test("Švicarac + playoff koji je počeo: veličina playoffa, repasaž i cijena su zaključani, a partije po rundi se mijenjaju i spremaju", async ({as, db, tournaments, healthy}) => {
  const {id} = await tournaments.make({
    name: "Počeo s playoffom",
    date: day(),
    max_teams: 8,
    format: "SWISS_PLAYOFF",
    playoff_size: 4,
    repechage: true,
    repechage_fee: 10,
    playoff_best_of: [3, 5],
    third_place_best_of: 3,
  });
  await db.tournament.update({where: {tournament_id: id}, data: {started_at: new Date(), registrations_open: false}});

  const page = await as("admin");
  await page.goto(`/turniri/${id}/upravljanje?view=podaci`);
  const formats = page.getByRole("radiogroup", {name: "Format turnira"});
  const size = page.getByRole("radiogroup", {name: "Ekipa u playoffu"});
  const repechage = page.getByRole("radiogroup", {name: "Repasaž"});
  await expect(formats.getByRole("radio", {name: /^Švicarac \+ playoff/})).toBeChecked();
  await expect(formats.getByRole("radio", {name: /^Švicarac (?!\+)/})).toBeDisabled();
  await expect(page.getByText(LOCKED)).toBeVisible();
  await expect(size.getByRole("radio", {name: "4"})).toBeChecked();
  for (const n of ["4", "8", "16", "32"]) await expect(size.getByRole("radio", {name: n})).toBeDisabled();
  await expect(repechage.getByRole("radio", {name: "Da"})).toBeChecked();
  for (const v of ["Da", "Ne"]) await expect(repechage.getByRole("radio", {name: v})).toBeDisabled();
  await expect(page.getByRole("spinbutton", {name: "Cijena repasaža · € po ekipi"})).toBeDisabled();

  // the games: 1/2 finala of 3, Za 3. mjesto of 3, the final of 5; the final goes to 7 and is saved
  for (const [round, n] of [["1/2 finala", "3"], ["Za 3. mjesto", "3"], ["Finale", "5"]]) await expect(games(page, round)).toHaveText(n);
  await expect(page.getByRole("button", {name: "Povećaj: Finale"})).toBeEnabled();
  await page.getByRole("button", {name: "Povećaj: Finale"}).click();
  await page.getByRole("button", {name: "Spremi promjene"}).click();
  await expect(page.getByText("Promjene su spremljene.")).toBeVisible();
  const t = await db.tournament.findUniqueOrThrow({where: {tournament_id: id}});
  expect([t.format, t.playoff_size, t.repechage, t.repechage_fee, t.playoff_best_of, t.third_place_best_of]).toEqual(["SWISS_PLAYOFF", 4, true, 10, [3, 7], 3]);
  await healthy(page);
});
