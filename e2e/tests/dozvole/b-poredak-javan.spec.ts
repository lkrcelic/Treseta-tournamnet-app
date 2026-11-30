// A league's Ukupni poredak is public (DECISIONS 119.7: Pozovi društvo shares it with a friend without an account): a
// guest reads the page, by the league's id and through /league/current, with the league's team rows, and the API gives
// a guest the rows without any team's photo, while a signed-in player gets the photos it may see.
import {idsOf} from "../../helpers/a";
import {expect, test} from "../../helpers/fixtures";

type Row = {team_id: number; team: {team_name: string}; photo_url: string | null};

test("gost čita Ukupni poredak lige s redovima ekipa, i preko /league/current", async ({as, api, app, db, healthy}) => {
  const ids = await idsOf(app, db);
  const guest = await api("guest");
  // the league's leader, as the API gives the guest the rows
  const leader = async (league: number) => {
    const res = await guest.get(`/api/leagues/${league}/standings`);
    expect(res.status()).toBe(200);
    const rows: Row[] = (await res.json()).standings;
    expect(rows.length, `league ${league} has standings`).toBeGreaterThan(0);
    return rows[0].team.team_name;
  };
  const page = await as("guest");
  // the table's first place: the podium's first row
  const first = page.getByRole("list", {name: "Prva tri mjesta"}).getByRole("listitem").first();
  await page.goto(`/league/${ids.league}/standings`);
  await expect(page).toHaveURL(new RegExp(`/league/${ids.league}/standings$`));
  await expect(page.getByRole("heading", {name: "Ukupni poredak"})).toBeVisible();
  await expect(first).toContainText(await leader(ids.league));

  // the league being played now, without naming it: the guest lands on its standings, not on Prijava
  await page.goto("/league/current/standings");
  await expect(page).toHaveURL(/\/league\/\d+\/standings$/);
  const current = Number(new URL(page.url()).pathname.split("/")[2]);
  await expect(page.getByRole("heading", {name: "Ukupni poredak"})).toBeVisible();
  await expect(first).toContainText(await leader(current));
  await healthy(page);
});

test("gost u Ukupnom poretku ne dobiva slike ekipa, prijavljeni igrač dobiva one koje smije vidjeti", async ({api, app, db}) => {
  const ids = await idsOf(app, db);
  const read = async (who: string): Promise<Row[]> => {
    const res = await (await api(who)).get(`/api/leagues/${ids.league}/standings`);
    expect(res.status(), who).toBe(200);
    return (await res.json()).standings;
  };
  const guest = await read("guest");
  // a team of the league with a photo every signed-in player sees (the seed gives ~10% of teams one, most for all)
  const shown = await db.team.findFirst({
    where: {team_id: {in: guest.map((r) => r.team_id)}, photo_updated_at: {not: null}, photo_visibility: "ALL", photo_blocked: false},
    select: {team_id: true},
  });
  expect(shown, "the seed gives a team of the league a photo for everyone").not.toBeNull();

  expect(guest.filter((r) => r.photo_url != null)).toEqual([]);
  const player = await read("player");
  expect(player.find((r) => r.team_id === shown!.team_id)?.photo_url).toBeTruthy();
});
