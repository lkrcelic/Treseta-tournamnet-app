// C3 · Format turnira on the player's phone (DECISIONS 159): a Švicarac + playoff tournament says its format and its
// repasaž's price in O turniru, and a team signs up to it as to any tournament; a Švicarac reads as before.
import {addTeams, day, escape, expect, pickTeams, test} from "../../helpers/c3";

test("igrač na turniru Švicarac + playoff vidi format i cijenu repasaža te prijavljuje svoju ekipu", async ({as, db, admin, tournaments, healthy}) => {
  const [mine, ...others] = await pickTeams(db, 3, {phones: 1});
  const t = await tournaments.make({
    name: "Kup s repasažom",
    date: day(5),
    gathering_time: "17:30",
    start_time: "18:00",
    rounds: 6,
    max_teams: 16,
    format: "SWISS_PLAYOFF",
    playoff_size: 8,
    repechage: true,
    repechage_fee: 10,
    playoff_best_of: [3, 3, 5],
    third_place_best_of: 3,
  });
  const swiss = await tournaments.make({name: "Obični kup", date: day(6), max_teams: 16});
  await addTeams(admin, t.id, others);

  const page = await as(mine.phone!);
  await page.goto(`/turniri/${t.id}`);
  const about = page.getByRole("region", {name: "O turniru"});
  await expect(about).toContainText("6 kola švicarca + playoff 8");
  await expect(about).toContainText("Od 2. kola ispadaju zadnji · repasaž za ispale");
  await expect(about).toContainText("Repasaž 10 € po ekipi");
  await expect(about).toContainText("Kupuje se na turniru, kod organizatora");

  // Prijavi se → Koju ekipu prijavljuješ? → Prijavi ekipu, as on any tournament
  const open = page.getByRole("region", {name: "Prijave otvorene"});
  await open.getByRole("button", {name: "Prijavi se", exact: true}).click();
  const sheet = page.getByRole("dialog", {name: "Koju ekipu prijavljuješ?"});
  await sheet.getByRole("radio", {name: new RegExp(`^${escape(mine.name)} `)}).click();
  await sheet.getByRole("button", {name: `Prijavi ekipu ${mine.name}`}).click();
  const joined = page.getByRole("dialog", {name: `${mine.name} su prijavljeni`});
  await joined.getByRole("button", {name: "Na stranicu turnira"}).click();
  await expect(page.getByRole("region", {name: "Prijavljeni ste"})).toContainText(mine.name);
  await expect(page.getByRole("region", {name: "Prijavljene ekipe"}).getByRole("heading")).toHaveText("Prijavljene ekipe · 3");
  const player = mine.players.find((p) => p.username === mine.phone)!;
  const entry = await db.tournamentTeam.findUniqueOrThrow({where: {tournament_id_team_id: {tournament_id: t.id, team_id: mine.id}}});
  expect([entry.status, entry.registered_by]).toEqual(["REGISTERED", player.id]);
  await healthy(page);

  // a Švicarac reads as before: its Kolos in pairs, one standing, no repasaž
  await page.goto(`/turniri/${swiss.id}`);
  await expect(about).toContainText("3 kola");
  await expect(about).toContainText("Igra se u parovima · jedan poredak");
  await expect(about).not.toContainText("švicarca");
  await expect(about).not.toContainText("Repasaž");
  await healthy(page);
});
