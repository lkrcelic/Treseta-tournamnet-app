// Natjecanja · Završeno (Bela's REDESIGN_PLAN.md package 3, DECISIONS 112): a tournament the player's team played to its
// end says the team's final place, as the tournament's Poredak i rezultati has it. The tournament is the test's own
// (own.make), played through both of its Kolos. Treseta: Bela's spec on Treseta's C3 helpers (a 44 : 0 match a table).
import {closeSignUps, expect, freeTeams, handsTo, koloTables, markArrived, playTable, publishNextKolo, test} from "../../helpers/c3";

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

test("Natjecanja · Završeno: turnir koji je ekipa odigrala do kraja kaže njeno konačno mjesto iz Poretka i rezultata", async ({as, api, db, own, healthy}) => {
  test.setTimeout(120_000);
  const teams = await freeTeams(db, 4, {size: 2});
  const id = await own.make({name: "Kup za Završeno", rounds: 2}, teams);
  const {tournament_name: name} = await db.tournament.findUniqueOrThrow({where: {tournament_id: id}});
  // only a team that confirmed arrival is drawn into a Kolo (Bela's DECISIONS 103): Označi dolazak, as Bela's makeReady
  await markArrived(own.admin, id, teams);
  await closeSignUps(own.admin, id);
  for (let k = 1; k <= 2; k++) {
    await publishNextKolo(own.admin, id);
    for (const t of await koloTables(db, id, k, teams)) if (t.team2) await playTable(await api(t.team1.phone), t.id, [handsTo(44, 0)]);
  }
  const me = teams[0];
  const results = (await (await (await api(me.phone)).get(`/api/tournaments/${id}/results`)).json()) as {phase: string; standings: {team_id?: number}[]};
  expect(results.phase, "both Kolos played: the tournament is over").toBe("finished");
  const place = results.standings.findIndex((s) => s.team_id === me.id) + 1;
  expect(place, "the team is in the standings").toBeGreaterThan(0);

  const page = await as(me.phone);
  await page.goto("/natjecanja?prikaz=zavrseno");
  const row = page.getByRole("tabpanel").getByRole("link", {name: new RegExp(`^${escape(name)}, `)});
  await expect(row).toHaveAccessibleName(new RegExp(`, Vaše mjesto: ${place}\\.$`));
  await expect(row).toHaveAttribute("href", `/turniri/${id}`);
  await healthy(page);
});
