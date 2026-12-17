// C3 · Kolo 1 of next Sunday's tournament on the organizer's computer (DECISIONS 175), as on the phone
// (c3-turnir-sljedece-nedjelje): Kola says that before the day Kolo 1 is only a sketch, Složi makes it of every team
// signed up, the side card says the day it goes out, and Objavi kolo stays off; the tables stay a draft.
import {addTeams, day, expect, pickTeams, test} from "../../helpers/c3";

// days from today to next Sunday (a Sunday today: the one after it)
const toSunday = () => {
  const weekday = new Date(`${day()}T12:00:00Z`).getUTCDay();
  return (7 - weekday) % 7 || 7;
};

test("na računalu Kolo 1 turnira sljedeće nedjelje: Složi daje skicu od prijavljenih ekipa, a Objavi kolo je zaključan do dana turnira", async ({as, admin, db, tournaments, healthy}) => {
  const teams = await pickTeams(db, 4);
  const sunday = day(toSunday());
  const t = await tournaments.make({name: "Nedjeljni kup", date: sunday, gathering_time: "17:30", start_time: "18:00", rounds: 3, max_teams: 8});
  await addTeams(admin, t.id, teams);

  const page = await as("admin");
  await page.goto(`/turniri/${t.id}/upravljanje?view=kola`);
  await expect(page.getByText("Do dana turnira Kolo 1 je samo skica, od svih prijavljenih ekipa. Objavljuje se na dan turnira.")).toBeVisible();
  await page.getByRole("button", {name: "Složi Kolo 1"}).click();
  await expect(page.getByRole("heading", {name: "Skica Kola 1"})).toBeVisible();
  const [, m, d] = sunday.split("-").map(Number);
  await expect(page.getByText(`Samo skica, od svih prijavljenih ekipa. Kolo se objavljuje na dan turnira (ned ${d}. ${m}.): tada ga složi ponovo, od ekipa koje potvrde dolazak.`)).toBeVisible();
  await expect(page.getByRole("button", {name: "Objavi kolo"})).toBeDisabled();
  for (const x of teams) await expect(page.getByRole("list", {name: "Kolo 1: 2 stola"})).toContainText(x.name);
  const drafts = await db.round.findMany({where: {tournamentRounds: {some: {tournament_id: t.id}}}, select: {status: true}});
  expect(drafts.map((r) => r.status)).toEqual(["DRAFT", "DRAFT"]);
  await healthy(page);
});
