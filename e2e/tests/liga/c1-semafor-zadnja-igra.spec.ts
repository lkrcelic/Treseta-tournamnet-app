// C1 · the admin's phone scorepad keeps the hand that matters in view of its list (#102): on opening a table the
// newest hand, after a new hand (Custom or Upiši igru) that hand, after a correction the corrected hand. The list
// shows about seven hands at 390 px, so a match of 8+ hands used to open at hand 1 with the newest hand hidden.
// The hands are Treseta's: custom 1 : 0 hands keep the match under 41. The test publishes its own one-table Kolo in
// "E2E · Novo kolo"; the `night` fixture removes it afterwards.
// Since 7.12. the list shows the newest hand at the top (the user: the hand played last comes first).
import type {Page} from "@playwright/test";
import {expect, pickTeams, test} from "../../helpers/c1";
import {addHands, enterHand, expectNewestFirst, expectTotal, handRow, handRows, publishTable, startMatch} from "../../helpers/scorepad";

// Hand n lies wholly inside the visible part of the scrolling list "Upisane igre"
async function expectInView(page: Page, n: number) {
  await expect
    .poll(
      () =>
        handRow(page, n).evaluate((row) => {
          const list = row.closest('[aria-label="Upisane igre"]');
          if (!list) return false;
          const r = row.getBoundingClientRect();
          const l = list.getBoundingClientRect();
          return r.top >= l.top - 1 && r.bottom <= l.bottom + 1;
        }),
      {message: `Igra ${n} se vidi u popisu igara`},
    )
    .toBe(true);
}

test("admin na semaforu vidi najnoviju igru na vrhu popisa kad otvori stol i kad upiše igru, a ispravljenu nakon ispravka (#102)", async ({as, db, night, healthy}) => {
  const {home, away} = await pickTeams(db, night.league.id);
  const table = await publishTable(night.admin, db, night.league.id, night.night, [home.id, away.id]);
  const matchId = await startMatch(night.admin, table.roundId);
  // eight custom hands of 1 : 0 for team1 (Treseta's match ends at 41, so eight normal hands of 11 would end it): 8 : 0
  await addHands(night.admin, matchId, Array.from({length: 8}, () => ({points: [1, 0] as [number, number], custom: true})));

  // the admin's scorepad (team1 on the left): Tko igra first, then the board, opened at the newest hand
  const page = await as("admin");
  await page.goto(`/league/${night.league.id}/daily-standings/table/${table.roundId}`);
  await expect(page.getByRole("heading", {name: /^Tko (igra|je igrao) ovu rundu\?$/})).toBeVisible();
  await page.getByRole("button", {name: /^Potvrdi/}).click();
  await expect(handRows(page)).toHaveCount(8);
  await expectInView(page, 8);
  await expectNewestFirst(page, 8);

  // Custom 5 : 4 → Igra 9 is in view (13 : 4, nobody at 41, so no "s ovim dosta" question)
  await page.getByRole("button", {name: "Custom"}).click();
  await page.getByLabel(`Bodovi ${table.team1.name}`).fill("5");
  await page.getByLabel(`Bodovi ${table.team2.name}`).fill("4");
  await page.getByRole("button", {name: "Spremi igru"}).click();
  await expect(handRows(page)).toHaveCount(9);
  await expectTotal(page, table.team1.name, 13);
  await expectInView(page, 9);

  // Upiši igru: team2 takes 6 of 11 → 5 : 6, Igra 10 is in view back on the board
  await enterHand(page, {team: table.team2.name, points: 6});
  await expectTotal(page, table.team1.name, 18);
  await expectTotal(page, table.team2.name, 10);
  await expectInView(page, 10);
  await expectNewestFirst(page, 10);

  // a correction of Igra 2 (3 : 0, not 1 : 0) comes back with Igra 2 in view, not the newest. Igra 2 is a custom hand,
  // which the admin's phone corrects in Custom (the hand's sheet), each team's points on its own
  await handRow(page, 2).click();
  await page.getByRole("button", {name: /^Custom/}).click();
  await page.getByLabel(`Bodovi ${table.team1.name}`).fill("3");
  await page.getByLabel(`Bodovi ${table.team2.name}`).fill("0");
  await page.getByRole("button", {name: "Spremi ispravak"}).click();
  await expect(handRows(page)).toHaveCount(10);
  await expect(handRow(page, 2)).toHaveAccessibleName(/^Igra 2: 3 prema 0, /);
  await expectInView(page, 2);
  await healthy(page);
});
