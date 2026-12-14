// C1 · Novo kolo on the computer (DECISIONS 146, 155): in league "E2E · Novo kolo" (no start time, so no Tu smo) every
// team starts as Nije potvrdila, and Dolazak's and Akcija's (i) say what they mean on hover; Potvrdi dolazak, Otišli and
// Vrati ekipu walk a team's arrival, the counts and the filters follow, and Kreiraj makes the Kolo of the teams that are
// here only. The server refuses a Kolo with a team that isn't here, naming it. The `night` fixture empties tonight
// (rounds and arrivals) before and after.
import {expect, test} from "../../helpers/c1";

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

test("Potvrdi dolazak, Otišli i Vrati ekipu odlučuju koje ekipe igraju novo kolo, a (i) uz Dolazak i Akciju na hover kaže što znače", async ({as, db, night, healthy}) => {
  const leagueId = night.league.id;
  const teams = await db.team.findMany({where: {leagueTeams: {some: {league_id: leagueId}}}, orderBy: {team_name: "asc"}});
  expect(teams).toHaveLength(8);
  const [a, b, c, gone, late] = teams;

  const page = await as("admin");
  await page.goto(`/league/${leagueId}/manage?view=create`);
  const table = page.getByRole("region", {name: "Ekipe večeras"});
  const rows = table.getByRole("listitem");
  const row = (name: string) => table.getByRole("listitem", {name, exact: true});
  const press = async (name: string, action: "Potvrdi dolazak" | "Otišli" | "Vrati ekipu") => row(name).getByRole("button", {name: `${action}: ${name}`}).click();
  const create = (n: string) => page.getByRole("button", {name: `Kreiraj kolo · ${n}`});

  // nobody is here yet, so there is no Kolo to make
  await expect(rows).toHaveCount(8);
  await expect(table.getByText("Nije potvrdila", {exact: true})).toHaveCount(8);
  await expect(create("0 ekipa")).toBeDisabled();

  // what Dolazak and Akcija mean is in their headers' (i), shown on hover; no note under Bilješke any more
  await expect(page.getByText(/pokazuje stanje/)).toHaveCount(0);
  await table.getByRole("button", {name: "O stupcu Dolazak"}).hover();
  await expect(page.getByRole("tooltip").filter({hasText: "Dolazak pokazuje stanje. Kolo igraju ekipe koje su tu. Liga nema vrijeme početka pa dolazak potvrđuješ ti."})).toBeVisible();
  await table.getByRole("button", {name: "O stupcu Akcija"}).hover();
  await expect(page.getByRole("tooltip").filter({hasText: "Potvrdi dolazak → Otišli (→ Vrati ekipu ako je greška). Kad kolo krene nema preskakanja."})).toBeVisible();
  await page.mouse.move(0, 0);
  await expect(page.getByRole("tooltip")).toHaveCount(0);

  // Potvrdi dolazak: Tu with the time, and the button becomes Otišli
  for (const t of [a, b, c, gone]) {
    await press(t.team_name, "Potvrdi dolazak");
    await expect(row(t.team_name)).toContainText(/Tu · \d{1,2}:\d{2}\s*Otišli$/);
  }
  await expect(page.getByRole("region", {name: "Večeras", exact: true})).toContainText(/^4\s*Tu\s*4\s*Nije potvrdilo\s*8\s*Ekipa u ligi/);
  await expect(create("4 ekipe")).toBeEnabled();

  // the filters: Tu shows the four, Nisu tu the rest
  await page.getByRole("radio", {name: /^Tu\b/}).click();
  await expect(rows).toHaveText([a, b, c, gone].map((t) => new RegExp(`^${escape(t.team_name)}`)));
  await page.getByRole("radio", {name: /^Nisu tu\b/}).click();
  await expect(rows).toHaveCount(4);
  await expect(table.getByText(/^Tu · /)).toHaveCount(0);
  await page.getByRole("radio", {name: /^Sve\b/}).click();
  await expect(rows).toHaveCount(8);

  // Otišli: Otišla with the time, out of the Kolo; Vrati ekipu, if it was a mistake, brings it back
  await press(gone.team_name, "Otišli");
  await expect(row(gone.team_name)).toContainText(/Otišla · \d{1,2}:\d{2}\s*Vrati ekipu$/);
  await expect(create("3 ekipe")).toBeEnabled();
  await press(gone.team_name, "Vrati ekipu");
  await expect(row(gone.team_name)).toContainText(/Tu · \d{1,2}:\d{2}\s*Otišli$/);
  await expect(create("4 ekipe")).toBeEnabled();
  // it leaves after all, and a late team comes
  await press(gone.team_name, "Otišli");
  await expect(row(gone.team_name)).toContainText("Otišla · ");
  await press(late.team_name, "Potvrdi dolazak");
  await expect(row(late.team_name)).toContainText("Tu · ");
  const here = [a, b, c, late];

  // the server pairs only the teams that are here: one that left is refused by name, and nothing is made
  const refused = await night.admin.post("/api/rounds/generate-multiple", {
    data: {league_id: leagueId, present_teams: [a.team_id, gone.team_id], numberOfRounds: 1, windowSize: 2, allowRepeats: true},
  });
  expect(refused.status()).toBe(400);
  expect(((await refused.json()) as {error: string}).error).toContain(`${gone.team_name} nije tu`);
  const tonightRounds = () => db.round.findMany({where: {leagueRounds: {some: {league_id: leagueId}}, round_date: new Date(night.night)}});
  expect(await tonightRounds()).toHaveLength(0);

  // Kreiraj: the Kolo of the four that are here
  await create("4 ekipe").click();
  await expect.poll(async () => (await tonightRounds()).length).toBeGreaterThan(0);
  const paired = new Set((await tonightRounds()).flatMap((r) => [r.team1_id, r.team2_id]));
  expect([...paired].sort((x, y) => x - y)).toEqual(here.map((t) => t.team_id).sort((x, y) => x - y));
  await healthy(page);
});
