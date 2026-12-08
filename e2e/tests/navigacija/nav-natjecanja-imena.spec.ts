// Long names on Natjecanja (the user, 8.12., with a screenshot of Završeno: "Same naming pattern we have for team names
// i want for tournament names in the tournament list"; DECISIONS 141): a row's name goes in the three steps of a team's
// name (option A, DECISIONS 135): full size, a bit smaller, then two tiny lines, instead of two or three lines at full
// size; the line under it stays on one line (option B, DECISIONS 137): a bit smaller, then "…". A short name and a short
// line keep their full size. Every tab draws its rows the same (NatRowLink); Sljedeće is the one a tournament of the
// test's own lands in without playing it. The tournaments and the place are the test's own, removed after it.
import type {Locator} from "@playwright/test";
import {day, escape, expect, test} from "../../helpers/c3";

const LONG = "Subota u centru ( only smokers zone )";
const PLACE = "Caffe bar Decibel i ljetna terasa (test)";

type Drawn = {fontSize: number; lines: number; cut: boolean};

// The text as the row draws it (the one element in the row whose whole text it is, or that holds it): its font size, its
// lines (each a line box at its own top) and whether it is cut (a box around it that clips holds more than it shows).
async function drawn(row: Locator, text: string, whole: boolean): Promise<Drawn | string> {
  return row.evaluate(
    (link, {text, whole}) => {
      const leaves = Array.from(link.querySelectorAll("*")).filter((e) => e.children.length === 0 && (whole ? e.textContent === text : (e.textContent ?? "").includes(text)));
      if (leaves.length !== 1) return `${leaves.length} copies of "${text}" in the row`;
      const leaf = leaves[0] as HTMLElement;
      let cut = false;
      for (let e = leaf.parentElement, i = 0; e && e !== link && i < 3; e = e.parentElement, i++) {
        const s = getComputedStyle(e);
        if ((s.overflowX === "hidden" || s.overflowY === "hidden") && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1)) cut = true;
      }
      return {fontSize: parseFloat(getComputedStyle(leaf).fontSize), lines: new Set(Array.from(leaf.getClientRects()).map((r) => Math.round(r.top))).size, cut};
    },
    {text, whole},
  );
}

test("Natjecanja: dugo ime turnira ide manjim slovima pa u dva sitna retka kao ime ekipe, a redak ispod ostaje jedan redak (manje pa …); kratko ostaje puno", async ({as, db, tournaments, healthy}) => {
  const drop = async () => {
    await db.tournament.updateMany({where: {location: {name: PLACE}}, data: {location_id: null}});
    await db.location.deleteMany({where: {name: PLACE}});
  };
  await drop();
  const place = await db.location.create({data: {name: PLACE, url: "https://maps.app.goo.gl/e2eNatjecanjaImena"}});
  try {
    const long = await tournaments.make({name: LONG, date: day(4), location_id: place.location_id, open_signups: true});
    const short = await tournaments.make({name: "Kup", date: day(4), open_signups: true});

    const page = await as("guest");
    await page.goto("/natjecanja");
    const panel = page.getByRole("tabpanel");
    const rowOf = (name: string) => panel.getByRole("link", {name: new RegExp(`^${escape(name)}, `)});
    await expect(rowOf(long.name)).toBeVisible();
    await expect(rowOf(short.name)).toBeVisible();

    // FitText may fit again after the first paint (fonts loaded, the row's width settled), so each reading waits for its outcome.
    // The long name: two tiny lines (72 % of 16 px), whole; the line under it: one line at 85 % of 13 px, ending in "…".
    await expect.poll(() => drawn(rowOf(long.name), long.name, true), {message: "the long name: two tiny lines, whole"}).toEqual({fontSize: 11.52, lines: 2, cut: false});
    await expect.poll(() => drawn(rowOf(long.name), PLACE.slice(0, 12), false), {message: "the line under it: one line, a bit smaller, then …"}).toEqual({fontSize: 11.05, lines: 1, cut: true});
    // the short ones keep the row's 16 and 13 px
    await expect.poll(() => drawn(rowOf(short.name), short.name, true), {message: "a short name: full size"}).toEqual({fontSize: 16, lines: 1, cut: false});
    await expect.poll(() => drawn(rowOf(short.name), "0/16", false), {message: "a short line under it: full size"}).toEqual({fontSize: 13, lines: 1, cut: false});
    await healthy(page);
  } finally {
    await drop();
  }
});
