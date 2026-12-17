// C3 · Kolo 2 and the end of a tournament, in a tournament of the test's own (five teams, two Kolos, one match a
// table; removed afterwards), with the tables played through the app's routes as the phones play them; and the world's
// finished tournament (tournaments.finished) as a player sees it.
// Expected values (src/app/_lib/tournaments.ts and matching/tournamentPairing.ts, Bela's DECISIONS on the Swiss Kolos):
// a table won is worth a point (one match a table), a bye too, with its 5 : 0; the standings go by points, then the
// difference; from Kolo 2 neighbours in the standings meet, nobody twice, and with an odd number the lowest team that
// hasn't had a bye gets Slobodna runda. Once the last Kolo is played the tournament is over and its first team wins.
import {BYE_MATCH_POINTS} from "@/app/_lib/game/scoring";
import {closeSignUps, expect, freeTeams, handsTo, type KoloTable, koloTables, markArrived, playTable, publishNextKolo, type Team, test} from "../../helpers/c3";
import {escape} from "../../helpers/scorepad";

// the table won by `winner`, `w : l`, as the round's sides store it
const wonBy = (table: KoloTable, winner: Team, [w, l]: [number, number]) => (table.team1.id === winner.id ? handsTo(w, l) : handsTo(l, w));

// a standings row as Poredak reads it: place, the team's letters and name, wins · draws · losses, points and the
// difference (−, not -)
const row = (place: number, team: {name: string}, [w, d, l]: [number, number, number], points: number, diff: number) =>
  new RegExp(`^${place}\\s*\\S{0,2}?${escape(team.name)}\\s*${w} POB · ${d} NER · ${l} IZG\\s*${points}\\s*${diff > 0 ? "\\+" : diff < 0 ? "−" : ""}${Math.abs(diff)}$`);

test("Kolo 2 pairs the teams by the standings with Slobodna runda for the lowest, and after the last Kolo the winner and the final standings are shown", async ({
  as,
  api,
  db,
  own,
  healthy,
}) => {
  test.setTimeout(180_000);
  const teams = await freeTeams(db, 5, {size: 2});
  const id = await own.make({name: "Švicarski sustav", rounds: 2}, teams);
  // only a team that confirmed arrival is drawn into a Kolo (Bela's DECISIONS 103): Označi dolazak for each
  await markArrived(own.admin, id, teams);
  await closeSignUps(own.admin, id);
  await publishNextKolo(own.admin, id);

  // Kolo 1, drawn: two tables and a bye
  const kolo1 = await koloTables(db, id, 1, teams);
  expect(kolo1).toHaveLength(3);
  const [a, b] = kolo1.filter((t) => t.team2 != null);
  const bye1 = kolo1.find((t) => t.team2 == null)!;
  expect(bye1.table).toBe(3);
  const byeMatches = await db.match.findMany({where: {round_id: bye1.id}});
  expect(byeMatches.map((m) => [m.player_pair1_score, m.player_pair2_score])).toEqual([[BYE_MATCH_POINTS, 0]]);
  // the first table won 44 : 0, the second 44 : 11
  const [w1, l1] = [a.team1, a.team2!];
  const [w2, l2] = [b.team1, b.team2!];
  const byeTeam = bye1.team1;
  await playTable(await api(w1.phone), a.id, [wonBy(a, w1, [44, 0])]);
  await playTable(await api(w2.phone), b.id, [wonBy(b, w2, [44, 11])]);

  // after Kolo 1: w1 1 (+44), w2 1 (+33), the bye 1 (+5), l2 0 (−33), l1 0 (−44); Kolo 2's draft is made by itself:
  // w1 – w2, the bye team – l2, and the bye for l1, the lowest
  const kolo2Draft = await db.round.findMany({where: {tournamentRounds: {some: {tournament_id: id}}, round_number: 2}, orderBy: {table_number: "asc"}});
  expect(kolo2Draft.map((r) => [r.status, r.team1_id, r.team2_id])).toEqual([
    ["DRAFT", w1.id, w2.id],
    ["DRAFT", byeTeam.id, l2.id],
    ["DRAFT", l1.id, 0],
  ]);

  // the admin's phone shows the draft and publishes it
  const admin = await as("admin");
  await admin.goto(`/turniri/${id}/upravljanje?view=kola&kolo=2`);
  await expect(admin.getByRole("heading", {name: "Skica kola"})).toBeVisible();
  const draft = admin.getByRole("list", {name: "Skica Kola 2, stolovi"}).getByRole("listitem");
  await expect(draft).toHaveCount(3);
  await expect(draft.nth(0)).toHaveText(new RegExp(`^1\\s*${escape(w1.name)}\\s*vs\\s*${escape(w2.name)}$`));
  await expect(draft.nth(1)).toHaveText(new RegExp(`^2\\s*${escape(byeTeam.name)}\\s*vs\\s*${escape(l2.name)}$`));
  await expect(draft.nth(2)).toContainText(l1.name);
  await admin.getByRole("button", {name: "Objavi kolo"}).click();
  await expect(admin.getByRole("heading", {name: "Kolo 2", level: 1})).toBeVisible();
  await healthy(admin);

  // Kolo 2: w2 beats w1 44 : 11, the bye team beats l2 44 : 0
  const kolo2 = await koloTables(db, id, 2, teams);
  await playTable(await api(w2.phone), kolo2[0].id, [wonBy(kolo2[0], w2, [44, 11])]);
  await playTable(await api(byeTeam.phone), kolo2[1].id, [wonBy(kolo2[1], byeTeam, [44, 0])]);

  // the end: w2 2 (+66), the bye team 2 (+49), w1 1 (+11), l1 1 with its bye (−39), l2 0 (−77)
  const page = await as(w2.phone);
  await page.goto(`/turniri/${id}`);
  await expect(page.getByRole("heading", {name: `E2E C3 · Švicarski sustav`, level: 1})).toBeVisible();
  await expect(page.getByText(/^Završeno .* · 5 ekipa$/)).toBeVisible();
  // Završeno natjecanje (Bela's DECISIONS 176): the winner played it, so Vaš turnir with its place of five, two wins
  // and no loss, the difference; the rows under it
  const mine = page.getByRole("region", {name: "Vaš turnir"});
  await expect(mine).toContainText(/1\. mjesto\s*od 5/);
  await expect(mine).toContainText(w2.name);
  await expect(mine.getByRole("list", {name: "Rezultati"})).toContainText(/^2\s*pobjede\s*0\s*poraza\s*\+66\s*razlika$/);
  const rows = page.getByRole("navigation", {name: "Turnir"});
  await expect(rows.getByRole("link", {name: /^Poredak turnira/})).toContainText(`Pobjednik ${w2.name}`);
  await expect(rows.getByRole("link", {name: /^Moje partije/})).toContainText("2 kola · 2 pobjede");
  // Statistika is there, off: no link
  await expect(rows.getByText("Uskoro dolazi")).toBeVisible();
  // Podijeli (a finished tournament only) copies its address
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", {name: "Podijeli"}).click();
  await expect(page.getByRole("status")).toHaveText("Poveznica je kopirana.");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url());
  // Moje partije: the team's two tables, Kolo by Kolo, each won
  await rows.getByRole("link", {name: /^Moje partije/}).click();
  await expect(page).toHaveURL(new RegExp(`/turniri/${id}/moje-partije$`));
  await expect(page.getByRole("heading", {name: "Moje partije", level: 1})).toBeVisible();
  const cards = page.getByRole("region", {name: "E2E C3 · Švicarski sustav"}).getByRole("listitem");
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(0)).toContainText(/^Kolo 1 · Stol \d+POBJEDA/);
  await expect(cards.nth(1)).toContainText(/^Kolo 2 · Stol \d+POBJEDA/);
  await healthy(page);
  await page.goBack();
  await page.getByRole("navigation", {name: "Turnir"}).getByRole("link", {name: /^Poredak turnira/}).click();
  await expect(page).toHaveURL(new RegExp(`/turniri/${id}/poredak$`));
  await expect(page.getByRole("heading", {name: "Poredak", level: 1})).toBeVisible();
  await expect(page.getByText("Konačni poredak")).toBeVisible();
  await expect(page.getByRole("tablist", {name: "Prikaz"}).getByRole("tab")).toHaveText(["Poredak", "Kolo 1", "Kolo 2"]);
  const standings = page.getByRole("tabpanel", {name: "Poredak"}).getByRole("listitem");
  await expect(standings).toHaveText([
    row(1, w2, [2, 0, 0], 2, 66),
    row(2, byeTeam, [2, 0, 0], 2, 49),
    row(3, w1, [1, 0, 1], 1, 11),
    row(4, l1, [1, 0, 1], 1, -39),
    row(5, l2, [0, 0, 2], 0, -77),
  ]);
  await healthy(page);
  // over: every table closed, and no Kolo 3 made after the last Kolo
  expect(await db.round.count({where: {tournamentRounds: {some: {tournament_id: id}}, open: true}})).toBe(0);
  expect(await db.round.count({where: {tournamentRounds: {some: {tournament_id: id}}, round_number: {gt: 2}}})).toBe(0);
});

// Bela #85 on the new Početna (Bela's REDESIGN_PLAN.md package 2, fc8dcc5d's test on Treseta's helpers): status 3 for
// the player's tournament reads the tournaments and the player's table every 30 s, so the box on top turns into the new
// Kolo's table
test("Početna reads the player's table again every 30 s while their tournament is played (Bela #85), and Poredak i kola under it opens on the new Kolo with the team's table first, its Započni igru and Poredak with Vaše mjesto", async ({
  as,
  api,
  db,
  own,
  healthy,
}) => {
  test.setTimeout(120_000);
  const teams = await freeTeams(db, 4, {size: 2});
  const id = await own.make({name: "Kup na Početnoj", rounds: 2}, teams);
  const {tournament_name: name} = await db.tournament.findUniqueOrThrow({where: {tournament_id: id}});
  // only a team that confirmed arrival is drawn into a Kolo (Bela's DECISIONS 103): Označi dolazak for each
  await markArrived(own.admin, id, teams);
  await closeSignUps(own.admin, id);
  await publishNextKolo(own.admin, id);
  const kolo1 = await koloTables(db, id, 1, teams);
  for (const t of kolo1) await playTable(await api(t.team1.phone), t.id, [wonBy(t, t.team1, [44, 0])]);
  // a team that lost its Kolo 1 table: Kolo 2 seats it after Stol 1, so "the team's table first" is the panel's doing
  const me = kolo1[0].team2!;

  const page = await as(me.phone);
  await page.clock.install();
  await page.goto("/");
  // status 3: the tournament's box (between Kolos, the card Bela's user picked over 01 A's Sljedeći stol: Kolo 2 uskoro,
  // with the team and the opponent still to be drawn; Bela's DECISIONS 117) and Odlazimo under it, no cards to swipe,
  // and no Poredak i rezultati: the pills under the box have the standings and Kola (PocS3bF)
  const between = page.getByRole("link", {name: `${name}: Kolo 2 uskoro`});
  await expect(between).toContainText("STOL ?");
  await expect(between).toContainText("Kolo 2/2");
  await expect(between).toContainText(me.name);
  await expect(between).toContainText("Protivnik nakon ždrijeba");
  await expect(page.getByRole("button", {name: "Odlazimo", exact: true})).toBeVisible();
  await expect(page.getByRole("link", {name: /^Poredak i rezultati/})).toHaveCount(0);
  await expect(page.getByRole("region", {name: "Tvoja natjecanja"})).toHaveCount(0);
  await expect(page.getByRole("button", {name: /Započni igru$/})).toHaveCount(0);

  await publishNextKolo(own.admin, id);
  const kolo2 = await koloTables(db, id, 2, teams);
  const mine = kolo2.find((t) => t.team1.id === me.id || t.team2?.id === me.id);
  expect(mine, "Kolo 2 seats every team").toBeDefined();
  await page.clock.fastForward(30_000);
  // the table says its Kolo of the tournament's two, and Odlazimo under it becomes Odlazimo nakon ovog kola
  await expect(page.getByRole("button", {name: new RegExp(`^STOL ${mine!.table} Kolo 2/2 ${escape(me.name)} .*Započni igru$`)})).toBeVisible();
  await expect(page.getByRole("button", {name: "Odlazimo nakon ovog kola"})).toBeVisible();
  await expect(page.getByRole("link", {name: /^Poredak i rezultati/})).toHaveCount(0);
  await healthy(page);

  // under it the tournament's Poredak i kola (package 2b): Kolo 2 open, the team's table first; Poredak with Vaše mjesto
  expect(mine!.table).toBeGreaterThan(1);
  const pills = page.getByRole("region", {name: "Turnir"}).getByRole("tablist", {name: "Poredak i kola"});
  await expect(pills.getByRole("tab", {selected: true})).toHaveText("Kolo 2");
  const kolo = page.getByRole("tabpanel", {name: "Kolo 2"});
  const first = kolo.getByRole("listitem").first();
  await expect(first).toContainText(`Stol ${mine!.table}`);
  await expect(first).toContainText(me.name);
  // marked by the cream card alone: no "Vaš stol" pill (user 7.12.), and no Nije počelo in its place
  await expect(first).toHaveAttribute("aria-current", "true");
  await expect(first).not.toContainText("Vaš stol");
  await expect(first).not.toContainText("Nije počelo");
  // every other table opens its Pregled stola
  const other = kolo2.find((t) => t.id !== mine!.id)!;
  await expect(kolo.getByRole("link", {name: new RegExp(`^Stol ${other.table}(, pušački)?: .*Otvori stol$`)})).toHaveAttribute("href", `/turniri/${id}/stol/${other.id}`);
  await pills.getByRole("tab", {name: "Poredak"}).click();
  await expect(page.getByRole("region", {name: "Vaše mjesto"})).toContainText(me.name);
  // A phone whose screen ends above the pills: Početna opens at its top, the open Kolo scrolls only the strip of pills
  // sideways, not the page down to it. And the team's own table starts the game from the panel (Tko igra of that table),
  // tapped where a player taps it, on its Započni igru pill: a team's name on the card is that team's own link
  const tap = await as(me.phone!);
  await tap.setViewportSize({width: 390, height: 480});
  await tap.goto("/");
  const ownRow = tap.getByRole("tabpanel", {name: "Kolo 2"}).getByRole("listitem").first();
  await expect(ownRow).toContainText(me.name);
  await expect(tap.getByRole("tablist", {name: "Poredak i kola"}).getByRole("tab", {selected: true})).toHaveText("Kolo 2");
  expect(await tap.evaluate(() => window.scrollY), "Početna stays at its top").toBe(0);
  const go = ownRow.getByRole("button", {name: /Započni igru$/});
  const card = (await go.boundingBox())!;
  await go.click({position: {x: card.width - 40, y: 20}});
  await expect(tap).toHaveURL(new RegExp(`/round/lineup/${mine!.id}$`));
});

// Bela's DECISIONS 111: between its tables a tournament's team leaves from Početna too (Odlazimo under the day's card,
// as the league's has): it asks first, the team becomes Neaktivna, the button goes, and the next Kolo doesn't seat it
test("Odlazimo on Početna between a tournament's Kolos asks first, makes the team Neaktivna, and the next Kolo doesn't seat it", async ({as, api, db, own, healthy}) => {
  test.setTimeout(120_000);
  const teams = await freeTeams(db, 4, {size: 2});
  const id = await own.make({name: "Odlazak s Početne", rounds: 3}, teams);
  const {tournament_name: name} = await db.tournament.findUniqueOrThrow({where: {tournament_id: id}});
  // only a team that confirmed arrival is drawn into a Kolo (Bela's DECISIONS 103): Označi dolazak for each
  await markArrived(own.admin, id, teams);
  await closeSignUps(own.admin, id);
  await publishNextKolo(own.admin, id);
  const kolo1 = await koloTables(db, id, 1, teams);
  for (const t of kolo1) await playTable(await api(t.team1.phone), t.id, [wonBy(t, t.team1, [44, 0])]);
  const me = kolo1[0].team2!;

  const page = await as(me.phone);
  await page.goto("/");
  await expect(page.getByRole("link", {name: `${name}: Kolo 2 uskoro`})).toBeVisible();
  await page.getByRole("button", {name: "Odlazimo", exact: true}).click();
  const sheet = page.getByRole("dialog", {name: "Odlazite?"});
  await expect(sheet).toContainText("Ekipa ne ulazi u iduća kola turnira. Odigrana kola ostaju u poretku.");
  await sheet.getByRole("button", {name: "Odlazimo"}).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole("button", {name: "Odlazimo", exact: true})).toHaveCount(0);
  const entry = await db.tournamentTeam.findUniqueOrThrow({where: {tournament_id_team_id: {tournament_id: id, team_id: me.id}}});
  expect(entry.active, "the team is Neaktivna").toBe(false);
  await healthy(page);

  // Kolo 2's draft was made before the team left, so it is made again (Složi ponovo), as the admin is told to
  const made = await own.admin.post(`/api/admin/tournaments/${id}/kola`, {data: {redo: true}});
  expect(made.ok(), `Složi kolo: ${await made.text()}`).toBeTruthy();
  const {number} = ((await made.json()) as {made: {number: number}}).made;
  const published = await own.admin.post(`/api/admin/tournaments/${id}/kola/${number}/publish`);
  expect(published.ok(), `Objavi kolo: ${await published.text()}`).toBeTruthy();
  const kolo2 = await koloTables(db, id, number, teams);
  expect(kolo2.some((t) => t.team1.id === me.id || t.team2?.id === me.id), "Kolo 2 doesn't seat the team that left").toBe(false);
});

test("a bye's match is won by the team that has the bye (winner_side), as a no-show's is", async ({db, own}) => {
  const teams = await freeTeams(db, 3, {size: 2});
  const id = await own.make({name: "Slobodna runda"}, teams);
  // only a team that confirmed arrival is drawn into a Kolo (Bela's DECISIONS 103): Označi dolazak for each
  await markArrived(own.admin, id, teams);
  await closeSignUps(own.admin, id);
  await publishNextKolo(own.admin, id);
  const bye = (await koloTables(db, id, 1, teams)).find((t) => t.team2 == null)!;
  const matches = await db.match.findMany({where: {round_id: bye.id}});
  expect(matches.map((m) => [m.player_pair1_score, m.player_pair2_score, m.winner_side])).toEqual([[BYE_MATCH_POINTS, 0, 1]]);
});

test("a finished tournament shows its winner, the final standings and every Kolo", async ({as, db, world, healthy}) => {
  const {id, name} = world.tournaments.finished;
  const t = await db.tournament.findUniqueOrThrow({where: {tournament_id: id}});
  // the standings from its tables played to the end: a table won is worth its matches, a draw 1; a skipped table counts
  // for nobody; then the difference of every match's points
  const tables = await db.round.findMany({
    where: {tournamentRounds: {some: {tournament_id: id}}, status: "PUBLISHED", open: false},
    include: {matches: true, team1: true, team2: true},
  });
  const totals = new Map<number, {name: string; won: number; drawn: number; lost: number; points: number; diff: number}>();
  for (const r of tables.filter((r) => r.attendance !== "SKIPPED")) {
    const diff = r.matches.reduce((sum, m) => sum + m.player_pair1_score - m.player_pair2_score, 0);
    for (const [team, won, lost, d] of [
      [r.team1, r.team1_wins, r.team2_wins, diff],
      [r.team2, r.team2_wins, r.team1_wins, -diff],
    ] as const) {
      if (team.team_id === 0) continue;
      const x = totals.get(team.team_id) ?? {name: team.team_name, won: 0, drawn: 0, lost: 0, points: 0, diff: 0};
      if (won > lost) {
        x.won++;
        x.points += r.matches_per_round;
      } else if (won === lost) {
        x.drawn++;
        x.points += 1;
      } else x.lost++;
      x.diff += d;
      totals.set(team.team_id, x);
    }
  }
  const [first, second] = Array.from(totals.values()).sort((a, b) => b.points - a.points || b.diff - a.diff);
  // the world's winner is clear on points or difference (no head-to-head needed)
  expect([first.points, first.diff]).not.toEqual([second.points, second.diff]);

  const page = await as("guest");
  await page.goto(`/turniri/${id}`);
  await expect(page.getByRole("heading", {name, level: 1})).toBeVisible();
  await expect(page.getByText(/^Završeno .* · 14 ekipa$/)).toBeVisible();
  await expect(page.getByRole("region", {name: "Pobjednik"})).toContainText(first.name);
  await expect(page.getByRole("region", {name: "Vaš turnir"})).toHaveCount(0);
  // a guest has no team in it: no Moje partije (Bela's DECISIONS 176)
  await expect(page.getByRole("navigation", {name: "Turnir"}).getByText("Moje partije")).toHaveCount(0);
  await page.getByRole("navigation", {name: "Turnir"}).getByRole("link", {name: /^Poredak turnira/}).click();
  await expect(page.getByText("Konačni poredak")).toBeVisible();
  await expect(page.getByRole("tablist", {name: "Prikaz"}).getByRole("tab")).toHaveText(["Poredak", ...Array.from({length: t.rounds}, (_, i) => `Kolo ${i + 1}`)]);
  const top = page.getByRole("list", {name: "Prva tri mjesta"}).getByRole("listitem");
  await expect(top).toHaveCount(3);
  await expect(top.first()).toHaveText(row(1, first, [first.won, first.drawn, first.lost], first.points, first.diff));
  await expect(page.getByRole("tabpanel", {name: "Poredak"}).getByRole("listitem")).toHaveCount(14);

  // every table of Kolo 1 ended (a guest reads them, nothing to open): a played one is završeno with its difference, a
  // no-show names its state, Nedolazak, with no difference (Bela's DECISIONS 118, 4278d4fc), a skipped one Preskočeno
  const kolo1 = tables.filter((r) => r.round_number === 1);
  await page.getByRole("tab", {name: "Kolo 1"}).click();
  const panel = page.getByRole("tabpanel", {name: "Kolo 1"});
  await expect(panel.getByRole("listitem", {name: /^Stol \d+: /})).toHaveCount(kolo1.length);
  for (const r of kolo1.filter((r) => r.attendance !== "SKIPPED")) {
    const end = r.attendance === "NO_SHOW" ? "nedolazak$" : "završeno, razlika ";
    await expect(panel.getByRole("listitem", {name: new RegExp(`^Stol ${r.table_number}: .*, ${end}`)})).toBeVisible();
  }
  await healthy(page);
});
