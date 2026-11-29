// Natjecanja · Završeno (REDESIGN_PLAN.md package 3, DECISIONS 112): a tournament the player's team played to its end
// says the team's final place, as the tournament's Poredak i rezultati has it. The tournament is the test's own
// (tournaments.make), played through both of its Kolos.
import {expect, makeReady, pickTeams, playTable, publishNextKolo, test} from "../../helpers/c3";

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const BIG = Array<number>(7).fill(152);

test("Natjecanja · Završeno: turnir koji je ekipa odigrala do kraja kaže njeno konačno mjesto iz Poretka i rezultata", async ({as, api, db, admin, tournaments, healthy}) => {
  const teams = await pickTeams(db, 4, {phones: 4});
  const t = await makeReady(tournaments.make, admin, teams, {name: "Kup za Završeno", rounds: 2});
  for (let k = 0; k < 2; k++) {
    const kolo = await publishNextKolo(admin, db, t.id);
    for (const table of kolo.tables) await playTable(admin, table.id, BIG);
  }
  const me = teams[0];
  const results = (await (await (await api(me.phone!)).get(`/api/tournaments/${t.id}/results`)).json()) as {phase: string; standings: {team_id?: number}[]};
  expect(results.phase, "both Kolos played: the tournament is over").toBe("finished");
  const place = results.standings.findIndex((s) => s.team_id === me.id) + 1;
  expect(place, "the team is in the standings").toBeGreaterThan(0);

  const page = await as(me.phone!);
  await page.goto("/natjecanja?prikaz=zavrseno");
  const row = page.getByRole("tabpanel").getByRole("link", {name: new RegExp(`^${escape(t.name)}, `)});
  await expect(row).toHaveAccessibleName(new RegExp(`, Vaše mjesto: ${place}\\.$`));
  await expect(row).toHaveAttribute("href", `/turniri/${t.id}`);
  await healthy(page);
});
