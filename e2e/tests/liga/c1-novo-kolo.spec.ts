// C1 · the admin starts tonight's league night on the phone: Večer lige → the league → Novo kolo → Tko igra večeras →
// Kreiraj → Skica kola → Odobri sva → Objavi → Dnevni poredak. League "E2E · Novo kolo" (no start time, so no Tu smo:
// nobody is here until the admin presses Potvrdi dolazak, and the Kolo is made of the teams that are here; DECISIONS
// 146, the phone's rows 149). The `night` fixture empties tonight before and after.
import {expect, test} from "../../helpers/c1";
import {escape} from "../../helpers/scorepad";

test("the admin creates tonight's Kolo with Novo kolo, approves and publishes it, and Dnevni poredak shows it", async ({as, db, night, healthy}) => {
  const leagueId = night.league.id;
  const teams = await db.team.findMany({where: {leagueTeams: {some: {league_id: leagueId}}}, orderBy: {team_name: "asc"}});
  expect(teams).toHaveLength(8);
  // two teams don't come tonight, so six play at three tables
  const out = teams.slice(-2).map((t) => t.team_name);
  const playing = teams.slice(0, 6).map((t) => t.team_name);
  // publishing numbers the Kolo after the league's last published one
  const last = await db.round.aggregate({_max: {round_number: true}, where: {leagueRounds: {some: {league_id: leagueId}}, status: "PUBLISHED"}});
  const kolo = (last._max.round_number ?? 0) + 1;

  const page = await as("admin");
  await page.goto("/");
  await expect(page.getByRole("heading", {name: "Večer lige"})).toBeVisible();
  await page.getByRole("button", {name: /^Liga: .*\. Promijeni ligu$/}).click();
  await page.getByRole("dialog", {name: "Odaberi ligu"}).getByRole("option", {name: new RegExp(`^${escape(night.league.name)} `)}).click();
  await expect(page.getByRole("button", {name: `Liga: ${night.league.name}. Promijeni ligu`})).toBeVisible();
  const tonight = page.getByRole("region", {name: "Večeras"});
  await expect(tonight).toContainText("Kola još nisu kreirana");
  await tonight.getByRole("button", {name: "Novo kolo"}).click();

  // Novo kolo: one Kolo tonight, and nobody here yet
  await expect(page.getByRole("heading", {name: "Novo kolo"})).toBeVisible();
  const rounds = page.getByRole("radiogroup", {name: "Broj kola večeras"});
  await rounds.getByRole("radio", {name: "1", exact: true}).click();
  await expect(rounds.getByRole("radio", {name: "1", exact: true})).toBeChecked();
  const who = page.getByRole("region", {name: "Tko igra večeras"});
  await expect(who.getByRole("status")).toHaveText(/^0 \/ 8\s*ekipa igra večeras$/);
  const sheet = page.getByRole("dialog", {name: "Tko igra večeras?"});
  const row = (name: string) => sheet.getByRole("listitem", {name, exact: true});
  const done = async () => {
    await sheet.getByRole("button", {name: "Gotovo"}).click();
    await expect(sheet).toBeHidden();
  };
  // Tko igra večeras?: Potvrdi dolazak under a team's name confirms it came ("Tu · 19:42") and turns into Otišli
  const confirm = async (names: string[]) => {
    await who.getByRole("button", {name: "Sve ekipe"}).click();
    for (const name of names) {
      await expect(row(name)).toContainText("Nije potvrdila");
      await sheet.getByRole("button", {name: `Potvrdi dolazak: ${name}`}).click();
      await expect(row(name)).toContainText(/Tu · \d{1,2}:\d{2}/);
      await expect(sheet.getByRole("button", {name: `Otišli: ${name}`})).toBeVisible();
    }
    await done();
  };
  // seven first: three tables and the bye's, which is a table like any other (DECISIONS 106), with a note under Tko igra
  await confirm([...playing, out[0]]);
  await expect(who.getByRole("status")).toHaveText(/^7 \/ 8\s*ekipa igra večeras$/);
  await expect(page.getByText("7 ekipa igra: jedna dobiva slobodnu rundu.")).toBeVisible();
  await expect(page.getByRole("button", {name: "Kreiraj 1 kolo · 4 stola"})).toBeVisible();
  // then one of them leaves (Otišli: Otišla · 22:10, its button Vrati ekipu), and six play
  await who.getByRole("button", {name: "Sve ekipe"}).click();
  await sheet.getByRole("button", {name: `Otišli: ${out[0]}`}).click();
  await expect(row(out[0])).toContainText(/Otišla · \d{1,2}:\d{2}/);
  await expect(sheet.getByRole("button", {name: `Vrati ekipu: ${out[0]}`})).toBeVisible();
  await done();
  await expect(who.getByRole("status")).toHaveText(/^6 \/ 8\s*ekipa igra večeras$/);
  await expect(page.getByText(/slobodnu rundu/)).toHaveCount(0);
  // Ne igra is the night's to-do list (DECISIONS 152): the one that left with its Dolazak and Vrati ekipu, the one that
  // didn't come with Nije potvrdila and Potvrdi dolazak, right on Novo kolo
  const notPlayingList = who.getByRole("list", {name: "Ekipe koje ne igraju"});
  const notPlaying = notPlayingList.getByRole("listitem");
  await expect(who).toContainText("2 ekipe ne igraju");
  await expect(notPlaying).toHaveText([
    new RegExp(`^${escape(out[0])}\\s*Otišla · \\d{1,2}:\\d{2}\\s*Vrati ekipu$`),
    new RegExp(`^${escape(out[1])}\\s*Nije potvrdila\\s*Potvrdi dolazak$`),
  ]);
  // Vrati ekipu there brings it back: it plays and leaves Ne igra; Otišli in Sve ekipe sends it off again
  await notPlayingList.getByRole("button", {name: `Vrati ekipu: ${out[0]}`}).click();
  await expect(who.getByRole("status")).toHaveText(/^7 \/ 8\s*ekipa igra večeras$/);
  await expect(notPlaying).toHaveText([new RegExp(`^${escape(out[1])}\\s*Nije potvrdila`)]);
  await expect(who).toContainText("1 ekipa ne igra");
  await who.getByRole("button", {name: "Sve ekipe"}).click();
  await sheet.getByRole("button", {name: `Otišli: ${out[0]}`}).click();
  await done();
  await expect(who.getByRole("status")).toHaveText(/^6 \/ 8\s*ekipa igra večeras$/);
  // on the server too: the six and the one that left, all by the admin (the last Otišli may still be on its way)
  const saved = () => db.leagueArrival.findMany({where: {league_id: leagueId}, include: {team: true}});
  await expect.poll(async () => (await saved()).filter((a) => a.left_at != null).map((a) => a.team.team_name)).toEqual([out[0]]);
  const arrivals = await saved();
  expect(arrivals.filter((a) => a.left_at == null).map((a) => a.team.team_name).sort()).toEqual([...playing].sort());
  expect(arrivals.filter((a) => a.left_at != null).map((a) => a.team.team_name)).toEqual([out[0]]);
  expect(arrivals.every((a) => a.by_admin)).toBe(true);
  await page.getByRole("button", {name: "Kreiraj 1 kolo · 3 stola"}).click();

  // Skica kola: Skica A, three tables, each playing team once
  await expect(page.getByRole("heading", {name: "Skica kola"})).toBeVisible();
  const draftList = page.getByRole("list", {name: "Skica A, stolovi"}).getByRole("listitem");
  await expect(draftList).toHaveCount(3);
  const tonightTables = () =>
    db.round.findMany({
      where: {leagueRounds: {some: {league_id: leagueId}}, round_date: new Date(night.night)},
      orderBy: {table_number: "asc"},
      include: {team1: true, team2: true},
    });
  const drafts = await tonightTables();
  expect(drafts.map((r) => r.status)).toEqual(["DRAFT", "DRAFT", "DRAFT"]);
  expect(drafts.flatMap((r) => [r.team1.team_name, r.team2.team_name]).sort()).toEqual([...playing].sort());
  await expect(draftList).toHaveText(drafts.map((r) => new RegExp(`^${r.table_number}\\s*${escape(r.team1.team_name)}\\s*vs\\s*${escape(r.team2.team_name)}$`)));

  await page.getByRole("button", {name: "Odobri sva"}).click();
  await expect(page.getByRole("button", {name: "Skica A: odobreno. Poništi odobrenje"})).toBeVisible();
  await page.getByRole("button", {name: "Objavi odobrena kola · 1/1"}).click();
  await expect(page.getByText("Sva kola su objavljena")).toBeVisible();
  await expect(page.getByRole("button", {name: `Kolo ${kolo}, objavljeno`})).toBeVisible();

  // published as Kolo <next>, the same tables
  const published = await tonightTables();
  expect(published.map((r) => [r.status, r.round_number, r.published_at != null])).toEqual(published.map(() => ["PUBLISHED", kolo, true]));
  expect(published.map((r) => [r.team1_id, r.team2_id])).toEqual(drafts.map((r) => [r.team1_id, r.team2_id]));

  // Dnevni poredak: tonight's teams in Tablica okupljanja, and the Kolo with its three tables, none started
  await page.getByRole("button", {name: "Otvori Dnevni poredak"}).click();
  await expect(page).toHaveURL(new RegExp(`/league/${leagueId}/daily-standings`));
  const gathering = page.getByRole("tabpanel", {name: "Tablica okupljanja"}).getByRole("listitem");
  await expect(gathering).toHaveCount(6);
  for (const name of playing) await expect(gathering.filter({has: page.getByRole("link", {name, exact: true})})).toHaveCount(1);
  await page.getByRole("tab", {name: `Kolo ${kolo}`}).click();
  const tables = page.getByRole("tabpanel", {name: `Kolo ${kolo}`}).getByRole("link", {name: /^Stol \d+: /});
  await expect(tables).toHaveCount(3);
  for (const [i, r] of published.entries()) {
    await expect(tables.nth(i)).toHaveAccessibleName(
      new RegExp(`^Stol ${r.table_number}: ${escape(r.team1.team_name)} 0, ${escape(r.team2.team_name)} 0, nije počelo\\. Otvori stol$`),
    );
  }
  await healthy(page);
});
