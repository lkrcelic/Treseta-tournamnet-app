// C3 · Upravljanje turnirom · Prijave on the computer as one table (DECISIONS 148, Claude Design "Ekipe večeri" K3):
// the teams in, the waiting list and Obrisane prijave in one list with Prijava and Dolazak, no Lista čekanja tab (Prijave
// counts "3 + 2"), the filters Tu / Nisu tu / Lista čekanja / Obrisane prijave and the search. The bin asks first and
// moves the team to Obrisane prijave (the first waiting team comes in), + takes a waiting team in (the limit grows by
// one), Vrati prijavu brings the removed team back (onto the waiting list, the tournament being full), and Otišli
// before Kolo 1 shows Otišla with the time until Vrati ekipu. On a tournament of the test's own: today, Okupljanje
// 00:00 and Početak 23:59, so Potvrda dolaska is open whenever the test runs.
import {addTeams, clock, day, escape, expect, markArrived, pickTeams, test} from "../../helpers/c3";

test("Prijave kao jedna tablica: filteri, kanta u Obrisane prijave, + s liste čekanja, Vrati prijavu, Otišli i Vrati ekipu", async ({as, db, admin, tournaments, healthy}) => {
  const [hh, mm] = clock(new Date()).split(":").map(Number);
  test.skip(hh * 60 + mm >= 23 * 60 + 58, "the window of this test's tournament closes at 23:59");
  const [a, b, c, w1, w2] = await pickTeams(db, 5);
  const t = await tournaments.make({name: "Turnir jedne tablice", date: day(), gathering_time: "00:00", start_time: "23:59", max_teams: 3});
  await addTeams(admin, t.id, [a, b, c, w1, w2]);
  await markArrived(admin, t.id, [a]);

  const page = await as("admin");
  await page.goto(`/turniri/${t.id}/upravljanje?view=prijave`);
  // one tab for the teams in and the waiting ones
  await expect(page.getByRole("tab", {name: /^Prijave/})).toContainText("3 + 2");
  await expect(page.getByRole("tab", {name: /^Lista čekanja/})).toHaveCount(0);
  await expect(page.getByRole("region", {name: "Dolasci"})).toContainText(/^1\s*Tu\s*2\s*Nije potvrdilo\s*0 od 2\s*Lista čekanja · tu/);

  const list = page.getByRole("list", {name: "Ekipe turnira"});
  const row = (name: string) => list.getByRole("listitem", {name, exact: true});
  const names = (teams: {name: string}[]) => teams.map((x) => new RegExp(`^${escape(x.name)}`));
  await expect(list.getByRole("listitem")).toHaveText(names([a, b, c, w1, w2]));
  await expect(row(a.name)).toContainText(/Prijavljena\s*Tu · \d{1,2}:\d{2}\s*Otišli$/);
  await expect(row(b.name)).toContainText(/Prijavljena\s*Nije potvrdila\s*Potvrdi dolazak$/);
  await expect(row(w1.name)).toContainText(/Lista čekanja 1\.\s*Nije potvrdila\s*Potvrdi dolazak$/);

  // the filters and the search
  const filter = (name: string) => page.getByRole("radiogroup", {name: "Prikaz ekipa"}).getByRole("radio", {name: new RegExp(`^${name}`)});
  await filter("Tu").click();
  await expect(list.getByRole("listitem")).toHaveText(names([a]));
  await filter("Nisu tu").click();
  await expect(list.getByRole("listitem")).toHaveText(names([b, c, w1, w2]));
  await filter("Lista čekanja").click();
  await expect(list.getByRole("listitem")).toHaveText(names([w1, w2]));
  await filter("Sve").click();
  const search = page.getByRole("searchbox", {name: "Traži ekipe ili igrače"});
  await search.fill(w2.name);
  await expect(list.getByRole("listitem")).toHaveText(names([w2]));
  await search.fill("");
  await expect(list.getByRole("listitem")).toHaveCount(5);

  // the bin asks first; the team goes to Obrisane prijave and the first waiting team comes in
  await row(b.name).getByRole("button", {name: `Obriši prijavu: ${b.name}`}).click();
  const ask = row(b.name).getByRole("alert");
  await expect(ask).toContainText(`Obrisati prijavu ekipe ${b.name}?`);
  await expect(ask).toContainText(`Prva ekipa s liste čekanja (${w1.name}) ulazi u turnir.`);
  await ask.getByRole("button", {name: "Obriši prijavu"}).click();
  await expect(list.getByRole("listitem")).toHaveText(names([a, c, w1, w2, b]));
  await expect(page.getByText("Obrisane prijave · 1", {exact: true})).toBeVisible();
  await expect(row(b.name)).toContainText(/Obrisana · \d{1,2}\. \d{1,2}\.\s*—$/);
  await expect(row(w1.name)).toContainText("Prijavljena");
  await filter("Obrisane prijave").click();
  await expect(list.getByRole("listitem")).toHaveText(names([b]));
  await filter("Sve").click();
  const removed = await db.tournamentRemovedEntry.findMany({where: {tournament_id: t.id}});
  expect(removed.map((r) => [r.team_id, r.by_admin])).toEqual([[b.id, true]]);

  // + takes the waiting team in: the limit grows by one
  await row(w2.name).getByRole("button", {name: `Uvrsti ${w2.name} s liste čekanja`}).click();
  await expect(row(w2.name)).toContainText("Prijavljena");
  await expect(page.getByRole("tab", {name: /^Prijave/})).toContainText("4");
  expect((await db.tournament.findUniqueOrThrow({where: {tournament_id: t.id}})).max_teams).toBe(4);

  // Vrati prijavu: as Dodaj ekipu, so onto the waiting list of the full tournament, and out of Obrisane prijave
  await row(b.name).getByRole("button", {name: `Vrati prijavu: ${b.name}`}).click();
  await expect(row(b.name)).toContainText(/Lista čekanja 1\.\s*Nije potvrdila/);
  await expect(page.getByText(/^Obrisane prijave · /)).toHaveCount(0);
  expect(await db.tournamentRemovedEntry.count({where: {tournament_id: t.id}})).toBe(0);

  // Otišli before Kolo 1: Otišla with the time (not Nije potvrdila), until Vrati ekipu
  await row(a.name).getByRole("button", {name: `Otišli: ${a.name}`}).click();
  await expect(row(a.name)).toContainText(/Otišla · \d{1,2}:\d{2}\s*Vrati ekipu$/);
  await expect(page.getByRole("region", {name: "Dolasci"})).toContainText(/^0\s*Tu\s*3\s*Nije potvrdilo/);
  const left = await db.tournamentTeam.findUniqueOrThrow({where: {tournament_id_team_id: {tournament_id: t.id, team_id: a.id}}});
  expect([left.arrived_at, left.left_at != null, left.active]).toEqual([null, true, true]);
  await row(a.name).getByRole("button", {name: `Vrati ekipu: ${a.name}`}).click();
  await expect(row(a.name)).toContainText(/Tu · \d{1,2}:\d{2}\s*Otišli$/);
  await healthy(page);
});
