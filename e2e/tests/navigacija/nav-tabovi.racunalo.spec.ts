// The redesign is for the phone only (REDESIGN_PLAN.md, answer 15): the computer keeps its desktop menu, has no
// player's bottom bar, and the tabs' addresses take it to its own page for the same thing.
import {expect, test} from "../../helpers/fixtures";

test("the computer has no player's bottom bar, and the tabs' addresses go to Turniri, Početna and Burza igrača", async ({as, healthy}) => {
  for (const who of ["player", "guest"] as const) {
    const page = await as(who);
    await page.goto("/");
    await expect(page.getByRole("main")).toBeVisible();
    await expect(page.getByRole("navigation", {name: "Glavna"})).toHaveCount(0);

    for (const [from, to] of [["/natjecanja", /\/turniri$/], ["/blok", /\/$/], ["/zajednica", /\/burza$/]] as const) {
      await page.goto(from);
      await expect(page, `${who} on ${from}`).toHaveURL(to);
      await expect(page.getByRole("navigation", {name: "Glavna"})).toHaveCount(0);
    }
    await healthy(page);
  }
});
