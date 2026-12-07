// C1 · the player's board keeps the hand just saved in view of its list (#107). The list shows about seven hands at
// 390 px, so after Spremi on a match of 10 hands the new hand used to stay hidden below the list: the save answered
// without the new hand's id, and the board scrolls to a hand only when it knows which one was added.
// The hands are Treseta's. The test publishes its own one-table Kolo in "E2E · Novo kolo"; the `night` fixture removes
// it afterwards.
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

test("igrač nakon Spremi vidi upravo upisanu igru na vrhu popisa i kad meč ima više igara nego stane u popis (#107)", async ({as, api, db, night, healthy}) => {
  const {home, away, phone} = await pickTeams(db, night.league.id);
  const table = await publishTable(night.admin, db, night.league.id, night.night, [home.id, away.id]);
  const matchId = await startMatch(night.admin, table.roundId);
  // nine custom hands of 1 : 0 for team1 from a teammate's phone (nine normal hands of 11 would end a match to 41): 9 : 0
  await addHands(await api(phone), matchId, Array.from({length: 9}, () => ({points: [1, 0] as [number, number], custom: true})));

  const page = await as(phone);
  await page.goto(`/ongoing-match/${matchId}`);
  await expect(handRows(page)).toHaveCount(9);
  await expectNewestFirst(page, 9);

  // Upiši igru: team2 takes 6 of 11 → 5 : 6, so 14 : 6; Igra 10 is in view back on the board
  await enterHand(page, {team: table.team2.name, points: 6});
  await expectTotal(page, table.team1.name, 14);
  await expectTotal(page, table.team2.name, 6);
  await expectInView(page, 10);
  await expectNewestFirst(page, 10);
  await healthy(page);
});
