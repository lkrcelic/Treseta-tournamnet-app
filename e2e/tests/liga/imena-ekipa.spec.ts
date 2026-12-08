// Long team names on the phone (the user, 8.12.: "three steps for the team name: 1. normal, 2. a bit smaller font,
// 3. tiny font for two rows"; DECISIONS 135): where a team's name sits in a box of its own, a name that doesn't fit
// gets a smaller font, then two tiny lines, instead of being cut with "…" at full size; a name that fits keeps its full
// size. Checked on the Kolo's tables and Tablica okupljanja of Dnevni poredak, the table's board on Pregled stola and
// Ukupni poredak.
// The two teams are the test's own, in "E2E · Novo kolo" (the c1 `night` fixture empties tonight before and after):
// a long name of words, and a single word as long as the longest real one ("sportsmacroeconomics", 8.12.), which on
// the board's narrow card has to break inside the word.
import type {Page} from "@playwright/test";
import {expect, test} from "../../helpers/c1";
import {publishTable, removeKolo} from "../../helpers/scorepad";

const LONG = "Dvajst do Grge Jankesa i Pere s Kvarnera";
const WORD = "Sportsmacroeconomics";

type Shown = {fontSize: number; lines: number; height: number; problems: string[]};

// A name as the screen shows it (the one element with exactly that text; screen-reader-only copies left out): its font
// size, its lines as laid out (two tiny lines that end in "…" still lay out the rest under the clip), the height it
// shows, and what is wrong with it: cut (a box around it that clips holds more than it shows) or out of its row (the
// closest `row` around it; none for the board, whose card grows with the name).
async function shown(page: Page, name: string, row: string | null): Promise<Shown> {
  return page.evaluate(
    ({name, row}) => {
      const leaves = Array.from(document.querySelectorAll("body *")).filter((e) => {
        const r = e.getBoundingClientRect();
        return e.children.length === 0 && e.textContent === name && r.width > 1 && r.height > 1;
      });
      if (leaves.length !== 1) return {fontSize: 0, lines: 0, height: 0, problems: [`${leaves.length} copies on the screen`]};
      const leaf = leaves[0] as HTMLElement;
      const problems: string[] = [];
      const clips: HTMLElement[] = [];
      for (let e = leaf.parentElement, i = 0; e && i < 4; e = e.parentElement, i++) {
        const s = getComputedStyle(e);
        if (s.overflowX === "hidden" || s.overflowY === "hidden") clips.push(e);
      }
      if (clips.some((e) => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1)) problems.push("cut");
      const n = (clips[clips.length - 1] ?? leaf).getBoundingClientRect();
      if (row) {
        const around = leaf.closest(row);
        const a = around?.getBoundingClientRect();
        if (!a) problems.push(`not in a ${row}`);
        else if (n.top < a.top - 0.5 || n.bottom > a.bottom + 0.5) problems.push("out of its row");
      }
      return {fontSize: parseFloat(getComputedStyle(leaf).fontSize), lines: leaf.getClientRects().length, height: Math.round(n.height), problems};
    },
    {name, row},
  );
}

// A long name as the test expects it: drawn smaller than the row's 16 px, and nothing wrong with it
async function smaller(page: Page, name: string, row: string): Promise<{smaller: boolean; problems: string[]}> {
  const s = await shown(page, name, row);
  return {smaller: s.fontSize > 0 && s.fontSize < 16, problems: s.problems};
}

test("dugo ime ekipe na mobitelu: manja slova, pa dva sitna retka, umjesto imena odrezanog s …, na stolovima kola, ploči stola i u poretku", async ({as, db, night, healthy}) => {
  const drop = () => db.team.deleteMany({where: {team_name: {in: [LONG, WORD]}}});
  await drop();
  const [long, word] = await Promise.all([LONG, WORD].map((team_name) => db.team.create({data: {team_name}})));
  await db.leagueTeam.createMany({data: [long, word].map((t) => ({league_id: night.league.id, team_id: t.team_id}))});
  let kolo: number | null = null;
  try {
    const table = await publishTable(night.admin, db, night.league.id, night.night, [long.team_id, word.team_id]);
    kolo = table.roundNumber;
    const page = await as("player");

    // Dnevni poredak · Kolo n: the table's two 44 px team rows, 16 px names
    await page.goto(`/league/${night.league.id}/daily-standings`);
    await page.getByRole("tab", {name: `Kolo ${table.roundNumber}`}).click();
    await expect(page.getByRole("link", {name: `Ekipa ${LONG}`})).toBeVisible();
    // FitText may fit again after the first paint (fonts loaded, the row's width settled), so each reading waits for its outcome
    await expect.poll(() => smaller(page, LONG, "div"), {message: "Kolo: the long name is drawn smaller, whole"}).toEqual({smaller: true, problems: []});
    await expect.poll(() => shown(page, WORD, "div"), {message: "Kolo: a name that fits keeps its full size"}).toMatchObject({fontSize: 16, lines: 1, problems: []});

    // Tablica okupljanja: tonight's two teams in the 64 px standings rows, the stats line under the name
    await page.getByRole("tab", {name: "Tablica okupljanja"}).click();
    await expect(page.getByRole("tabpanel", {name: "Tablica okupljanja"}).getByRole("listitem")).toHaveCount(2);
    await expect.poll(() => smaller(page, LONG, "li"), {message: "Tablica okupljanja: the long name is drawn smaller, whole"}).toEqual({smaller: true, problems: []});
    await expect.poll(() => shown(page, WORD, "li"), {message: "Tablica okupljanja: a name that fits keeps its full size"}).toMatchObject({fontSize: 16, lines: 1, problems: []});

    // Pregled stola: the board's two cards side by side, a name gets about 80 px next to the pips and its chevron. Both
    // names go to two tiny lines (72 % of 15 px); the single word breaks inside itself and is shown whole, the long name
    // is longer than two tiny lines there and ends in "…".
    await page.goto(`/league/${night.league.id}/daily-standings/table/${table.roundId}`);
    await expect(page.getByRole("link", {name: `Otvori ekipu ${WORD}`})).toBeVisible();
    // two tiny lines: 2 × 10.8 px × 1.15
    await expect.poll(() => shown(page, WORD, null), {message: "Pregled stola: the single word"}).toEqual({fontSize: 10.8, lines: 2, height: 25, problems: []});
    await expect.poll(() => shown(page, LONG, null), {message: "Pregled stola: the long name, two tiny lines ending in …"}).toMatchObject({fontSize: 10.8, height: 25, problems: ["cut"]});

    // Ukupni poredak: the season rows, the teams with zeros at the bottom
    await page.goto(`/league/${night.league.id}/standings`);
    await expect(page.getByRole("link", {name: LONG, exact: true})).toBeAttached();
    await expect.poll(() => smaller(page, LONG, "li"), {message: "Ukupni poredak: the long name is drawn smaller, whole"}).toEqual({smaller: true, problems: []});
    await expect.poll(() => shown(page, WORD, "li"), {message: "Ukupni poredak: a name that fits keeps its full size"}).toMatchObject({fontSize: 16, lines: 1, problems: []});
    await healthy(page);
  } finally {
    if (kolo != null) await removeKolo(night.admin, night.league.id, night.night, kolo);
    await drop();
  }
});
