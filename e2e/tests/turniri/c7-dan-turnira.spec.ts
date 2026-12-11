// C7 · the organizer runs the day of their own tournament on the phone: Potvrdi dolazak, Otišli and Vrati ekipu in
// Potvrda dolaska (Bela's DECISIONS 148), Prijave zatvorene → Složi Kolo 1 → Skica kola → Objavi kolo, Otišli once
// Kolo 1 is out and Vrati ekipu, a skipped
// table's Uredi ishod and Vrati stol, and a hand on the table's scorepad (on the screen, and through its routes).
// DECISIONS #86: the organizer runs their own tournament as the admin does (kola, Skica, Objavi, stolovi, rezultati,
// prijave, dolasci). Treseta's rules of the day (BELA_SYNC.md · Turniri; _lib/tournamentDay.ts): at 10 minutes without
// a game the table is skipped and both teams are out (in Kolo 1 with a ban on sign-ups); Uredi ishod (Treseta's own,
// 5183b955: the admin or the tournament's organizer) gives one team every match 5 : 0, as a no-show is won, and puts the
// other out; Vrati stol (Treseta's own, 3ad6bb93) plays the table as if both had come. A hand is Treseta's: 11 points
// between the teams, the keypad typing one team's.
// Each test makes its own tournament of today as the organizer (the `own` fixture: Novi turnir, Dodaj ekipu through the
// organizer's routes) and the fixture removes it afterwards.
import {NO_SHOW_SCORE} from "@/app/_lib/tournamentDay";
import {KOLO_1_TEXT} from "@/app/_interfaces/tournament";
import {expect, koloTables, markArrived, tableOutFor, test, zagrebClock} from "../../helpers/c7";
import {enterHand, handRow} from "../../helpers/scorepad";

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

test("on the day the organizer marks the teams that came with Potvrdi dolazak, and Otišli and Vrati ekipu put a mistake right", async ({as, own, db, healthy}) => {
  // Okupljanje 00:00, Početak 23:59: Potvrda dolaska is open, unless the start is about to pass while the test runs
  const [hour, minute] = zagrebClock(new Date()).split(":").map(Number);
  test.skip(hour * 60 + minute >= 23 * 60 + 50, "after 23:50 the tournament's start (23:59) would pass during the test");
  const t = await own({arrival: true, teams: 4});
  const [here1, here2, here3, away] = t.teams;
  const page = await as("organizer");
  await page.goto(`/turniri/${t.id}/upravljanje?view=prijave`);

  const card = page.getByRole("button", {name: /^Potvrda dolaska do 23:59 /});
  await expect(card).toContainText("0 tu · 4 nije potvrdilo");
  const list = page.getByRole("list", {name: "Prijavljene ekipe"});
  const row = (name: string) => list.getByRole("listitem").filter({has: page.getByText(name, {exact: true})});
  for (const team of [here1, here2, here3]) {
    await expect(row(team.name)).toContainText("Nije potvrdila");
    await row(team.name).getByRole("button", {name: `Potvrdi dolazak: ${team.name}`}).click();
    // Tu with the time, marked by the organizer (the status's title says who)
    await expect(row(team.name).getByTitle("Označio organizator")).toHaveText(/^Tu · \d{1,2}:\d{2}$/);
    await expect(row(team.name).getByRole("button", {name: `Otišli: ${team.name}`})).toBeVisible();
  }
  await expect(card).toContainText("3 tu · 1 nije potvrdilo");
  const atStart = page.getByRole("region", {name: "U 23:59"});
  await expect(atStart).toContainText("1 ekipa koja nije tu ne igra (ostaje prijavljena).");
  // no Aktivna switch any more: who plays Kolo 1 is who is here (Bela's DECISIONS 148)
  await expect(page.getByRole("switch")).toHaveCount(0);

  // a team marked by mistake: Otišli, and it is no longer here (Otišla, not Nije potvrdila), so the start time leaves it out
  await row(here3.name).getByRole("button", {name: `Otišli: ${here3.name}`}).click();
  await expect(row(here3.name)).toContainText(/Otišla · \d{1,2}:\d{2}/);
  await expect(card).toContainText("2 tu · 1 nije potvrdilo");
  await expect(atStart).toContainText("2 ekipe koje nisu tu ne igraju (ostaju prijavljene).");
  // Vrati ekipu: here again
  await row(here3.name).getByRole("button", {name: `Vrati ekipu: ${here3.name}`}).click();
  await expect(row(here3.name).getByTitle("Označio organizator")).toHaveText(/^Tu · /);
  await expect(card).toContainText("3 tu · 1 nije potvrdilo");

  const entries = await db.tournamentTeam.findMany({where: {tournament_id: t.id}});
  const entry = (id: number) => entries.find((e) => e.team_id === id)!;
  expect([here1, here2, here3, away].map((x) => [entry(x.id).arrived_at != null, entry(x.id).arrived_by_admin, entry(x.id).left_at, entry(x.id).active])).toEqual([
    [true, true, null, true],
    [true, true, null, true],
    [true, true, null, true],
    [false, false, null, true],
  ]);
  await healthy(page);
});

test("the organizer closes sign-ups, makes Kolo 1 with Složi Kolo 1 and publishes it", async ({as, own, organizer, db, healthy}) => {
  // no start time: the sign-ups close with the switch, and Kolo 1 is made after that
  const t = await own({teams: 4});
  const page = await as("organizer");
  await page.goto(`/turniri/${t.id}/upravljanje?view=prijave`);
  const open = page.getByRole("switch", {name: /^Prijave otvorene 4 od 4 ekipe/});
  await expect(open).toBeChecked();
  await open.click();
  await expect(page.getByRole("switch", {name: /^Prijave zatvorene 4 od 4 ekipe/})).not.toBeChecked();

  // only a team that confirmed arrival is drawn (Bela's DECISIONS 103): Potvrdi dolazak for the four
  await markArrived(organizer, t.id, t.teams);
  await page.reload();
  await page.getByRole("tab", {name: "Kola"}).click();
  await expect(page.getByText(KOLO_1_TEXT)).toBeVisible();
  await page.getByRole("button", {name: "Složi Kolo 1"}).click();

  // Skica kola: two tables, every team once, nobody sees them yet
  await expect(page.getByRole("heading", {name: "Skica kola"})).toBeVisible();
  await expect(page.getByRole("list", {name: "Skica Kola 1, stolovi"}).getByRole("listitem")).toHaveCount(2);
  const drafts = await koloTables(db, t.id, 1);
  expect(drafts.flatMap((d) => [d.team1.id, d.team2.id]).sort((a, b) => a - b)).toEqual(t.teams.map((x) => x.id).sort((a, b) => a - b));
  expect(await db.round.count({where: {id: {in: drafts.map((d) => d.id)}, status: "DRAFT"}})).toBe(2);

  await page.getByRole("button", {name: "Objavi kolo"}).click();
  await expect(page.getByRole("heading", {name: "Kolo 1", level: 1})).toBeVisible();
  for (const d of drafts) {
    await expect(page.getByRole("link", {name: new RegExp(`^Stol ${d.table}: ${escape(d.team1.name)} 0, ${escape(d.team2.name)} 0, nije počelo\\. Otvori stol$`)})).toBeVisible();
  }
  // published, and the tournament has started with its sign-ups closed
  const tables = await db.round.findMany({where: {id: {in: drafts.map((d) => d.id)}}});
  expect(tables.map((r) => [r.status, r.published_at != null])).toEqual([
    ["PUBLISHED", true],
    ["PUBLISHED", true],
  ]);
  const after = await db.tournament.findUniqueOrThrow({where: {tournament_id: t.id}});
  expect([after.started_at != null, after.registrations_open]).toEqual([true, false]);
  await healthy(page);
});

test("on Skica kola the organizer switches Pušački stolovi on and keeps only Stol 2: the team with the most smokers sits there, the pairs stay, and Skica and Kolo 1 mark it", async ({as, own, organizer, db, healthy}) => {
  // Bela's DECISIONS 127: the smoking tables are picked on Skica kola, as on the league's Novo kolo (before, in the form)
  const t = await own({teams: 4});
  const [smokers] = t.teams;
  // every active player of `smokers` smokes and nobody else in the tournament does; put back afterwards
  const players = await db.player.findMany({where: {teamPlayers: {some: {team_id: {in: t.teams.map((x) => x.id)}}}}, select: {id: true, smoker: true}});
  const smokerIds = (await db.teamPlayer.findMany({where: {team_id: smokers.id, player: {active: true}}, select: {player_id: true}})).map((p) => p.player_id);
  const pairsOf = (tables: Awaited<ReturnType<typeof koloTables>>) => tables.map((x) => [x.team1.id, x.team2.id].sort((a, b) => a - b).join("-")).sort();
  try {
    await db.player.updateMany({where: {id: {in: players.map((p) => p.id)}}, data: {smoker: false}});
    await db.player.updateMany({where: {id: {in: smokerIds}}, data: {smoker: true}});
    // Potvrdi dolazak for every team, then Prijave zatvorene
    await markArrived(organizer, t.id, t.teams);
    const closed = await organizer.patch(`/api/admin/tournaments/${t.id}/registrations`, {data: {open: false}});
    expect(closed.ok(), `Prijave zatvorene: ${await closed.text()}`).toBeTruthy();

    const page = await as("organizer");
    await page.goto(`/turniri/${t.id}/upravljanje?view=kola`);
    await page.getByRole("button", {name: "Složi Kolo 1"}).click();

    // Skica kola: Pušački stolovi off (the tournament has none yet), no smoking mark
    const skica = page.getByRole("list", {name: "Skica Kola 1, stolovi"});
    await expect(skica.getByRole("listitem")).toHaveCount(2);
    const smoking = page.getByRole("switch", {name: "Pušački stolovi"});
    await expect(smoking).toHaveAttribute("aria-checked", "false");
    await expect(skica.getByRole("img", {name: "Pušački stol"})).toHaveCount(0);
    const drawn = pairsOf(await koloTables(db, t.id, 1));

    // on: Stol 1 and 2 are picked, as in the league, so both tables are smoking ones
    await smoking.click();
    const chips = page.getByRole("group", {name: "Pušački stolovi"});
    await expect(chips.getByRole("button", {name: "Stol 1"})).toHaveAttribute("aria-pressed", "true");
    await expect(chips.getByRole("button", {name: "Stol 2"})).toHaveAttribute("aria-pressed", "true");
    await expect(skica.getByRole("img", {name: "Pušački stol"})).toHaveCount(2);

    // Stol 1 off: the smokers' match sits at Stol 2, the only one with the smoking mark; the draw stays
    await chips.getByRole("button", {name: "Stol 1"}).click();
    await expect(skica.getByRole("img", {name: "Pušački stol"})).toHaveCount(1);
    const smokersRow = skica.getByRole("listitem").filter({has: page.getByText(smokers.name, {exact: true})});
    await expect(smokersRow.getByRole("img", {name: "Pušački stol"})).toBeVisible();
    const n = smokerIds.length;
    await expect(page.getByRole("region", {name: "Pušački stolovi"})).toContainText(`Stol 2 · ${n} ${n === 1 ? "pušač" : "pušača"} u 1 ekipi`);
    await expect.poll(async () => (await db.tournament.findUniqueOrThrow({where: {tournament_id: t.id}})).smoking_tables).toEqual([2]);
    const [stol1, stol2] = await koloTables(db, t.id, 1);
    expect([stol2.table, [stol2.team1.id, stol2.team2.id].includes(smokers.id), pairsOf([stol1, stol2])]).toEqual([2, true, drawn]);

    // published, Kolo 1 says the same
    await page.getByRole("button", {name: "Objavi kolo"}).click();
    await expect(page.getByRole("heading", {name: "Kolo 1", level: 1})).toBeVisible();
    await expect(page.getByRole("link", {name: new RegExp(`^Stol 2, pušački: ${escape(stol2.team1.name)} 0, ${escape(stol2.team2.name)} 0, nije počelo\\. Otvori stol$`)})).toBeVisible();
    await expect(page.getByRole("link", {name: new RegExp(`^Stol 1: ${escape(stol1.team1.name)} 0, ${escape(stol1.team2.name)} 0, nije počelo\\. Otvori stol$`)})).toBeVisible();
    await healthy(page);
  } finally {
    for (const smoker of [true, false]) {
      await db.player.updateMany({where: {id: {in: players.filter((p) => p.smoker === smoker).map((p) => p.id)}}, data: {smoker}});
    }
  }
});

test("once their tournament has started the organizer takes a team out of the next Kolos with Otišli and brings it back with Vrati ekipu", async ({as, own, db, healthy}) => {
  const t = await own({teams: 4, kolo1: true});
  const [team] = t.teams;
  const page = await as("organizer");
  await page.goto(`/turniri/${t.id}/upravljanje?view=prijave`);
  const row = page.getByRole("list", {name: "Prijavljene ekipe"}).getByRole("listitem").filter({has: page.getByText(team.name, {exact: true})});
  // after Kolo 1 a registration isn't deleted any more: no bin
  await expect(row.getByRole("button", {name: `Obriši prijavu: ${team.name}`})).toHaveCount(0);
  await row.getByRole("button", {name: `Otišli: ${team.name}`}).click();

  // out after Kolo 1 as Otišla (Bela's DECISIONS 148); Vrati ekipu is there while the tournament runs
  await expect(row).toContainText(/Otišla · \d{1,2}:\d{2}/);
  await expect(row.getByTitle("Označio organizator · Otišla nakon Kola 1")).toBeVisible();
  let entry = await db.tournamentTeam.findUniqueOrThrow({where: {tournament_id_team_id: {tournament_id: t.id, team_id: team.id}}});
  expect([entry.excluded_at != null, entry.excluded_kolo, entry.excluded_reason]).toEqual([true, 1, "LEFT"]);

  await row.getByRole("button", {name: `Vrati ekipu: ${team.name}`}).click();
  await expect(row.getByRole("button", {name: `Otišli: ${team.name}`})).toBeVisible();
  await expect(row).not.toContainText("Otišla");
  entry = await db.tournamentTeam.findUniqueOrThrow({where: {tournament_id_team_id: {tournament_id: t.id, team_id: team.id}}});
  expect([entry.excluded_at, entry.excluded_kolo, entry.excluded_reason, entry.active]).toEqual([null, null, null, true]);
  await healthy(page);
});

test("a table skipped at 10 minutes gets the organizer's Uredi ishod: one team's win (5 : 0), the other out", async ({as, own, organizer, db, world, healthy}) => {
  const t = await own({teams: 4, kolo1: true});
  const [table] = await koloTables(db, t.id, 1);
  // nobody started a game and nobody answered: at 9 minutes the table still waits (Treseta's 10, Bela's 8), at 10 it is
  // skipped, both teams out and banned
  await tableOutFor(db, organizer, t.id, table.id, 9);
  expect((await db.round.findUniqueOrThrow({where: {id: table.id}})).attendance).toBeNull();
  await tableOutFor(db, organizer, t.id, table.id, 11);
  expect((await db.round.findUniqueOrThrow({where: {id: table.id}})).attendance).toBe("SKIPPED");

  const page = await as("organizer");
  await page.goto(`/turniri/${t.id}/upravljanje?view=kola&kolo=1`);
  const states = page.getByRole("region", {name: "Statusi stolova"});
  await expect(states.getByRole("link", {name: new RegExp(`^Stol ${table.table} Preskočen `)})).toBeVisible();
  await states.getByRole("button", {name: `Uredi ishod Stola ${table.table}`}).click();
  const sheet = page.getByRole("dialog", {name: `Ishod Stola ${table.table}`});
  await expect(sheet.getByRole("radio", {name: "Nitko · preskočen"})).toBeChecked();
  await sheet.getByRole("radio", {name: `Pobjeda: ${table.team1.name}`}).click();
  await expect(sheet).toContainText(`${table.team1.name} dobivaju svaku partiju stola ${NO_SHOW_SCORE[0]} : ${NO_SHOW_SCORE[1]} i ostaju u turniru bez zabrane prijava.`);
  await sheet.getByRole("button", {name: "Spremi ishod"}).click();
  await expect(sheet).toBeHidden();
  await expect(states.getByRole("link", {name: new RegExp(`^Stol ${table.table} Dodijeljena pobjeda `)})).toContainText(
    `pobjeđuju ${table.team1.name} · ${NO_SHOW_SCORE[0]} : ${NO_SHOW_SCORE[1]} po partiji · ${table.team2.name} isključeni`,
  );

  // the table: team1 won its match 5 : 0 (by winner_side, as Treseta counts a win); team2 is out with Kolo 1's ban, team1
  // is in without one
  const round = await db.round.findUniqueOrThrow({where: {id: table.id}, include: {matches: true}});
  expect([round.attendance, round.attendance_team_id, round.attendance_by, round.team1_wins, round.team2_wins, round.open]).toEqual([
    "NO_SHOW",
    table.team1.id,
    world.accounts.organizer.id,
    1,
    0,
    false,
  ]);
  expect(round.matches.map((m) => [m.player_pair1_score, m.player_pair2_score, m.winner_side])).toEqual([[NO_SHOW_SCORE[0], NO_SHOW_SCORE[1], 1]]);
  const entries = await db.tournamentTeam.findMany({where: {tournament_id: t.id, team_id: {in: [table.team1.id, table.team2.id]}}});
  expect(entries.find((e) => e.team_id === table.team1.id)!.excluded_at).toBeNull();
  expect(entries.find((e) => e.team_id === table.team2.id)!.excluded_reason).toBe("NO_SHOW");
  const bans = await db.signupBan.findMany({where: {tournament_id: t.id, team_id: {not: null}, lifted_at: null}});
  expect(bans.map((b) => b.team_id)).toEqual([table.team2.id]);
  await healthy(page);
});

test("Vrati stol puts the organizer's skipped table back in play, with both teams in and their bans lifted", async ({as, own, organizer, db, world, healthy}) => {
  const t = await own({teams: 4, kolo1: true});
  const [table] = await koloTables(db, t.id, 1);
  await tableOutFor(db, organizer, t.id, table.id, 11);
  expect(await db.signupBan.count({where: {tournament_id: t.id, team_id: {in: [table.team1.id, table.team2.id]}, lifted_at: null}})).toBe(2);

  const page = await as("organizer");
  await page.goto(`/turniri/${t.id}/upravljanje?view=kola&kolo=1`);
  const states = page.getByRole("region", {name: "Statusi stolova"});
  await states.getByRole("button", {name: `Vrati Stol ${table.table} u igru`}).click();
  const sheet = page.getByRole("dialog", {name: `Vratiti Stol ${table.table} u igru?`});
  await expect(sheet).toContainText("a zabrana prijava im se ukida");
  await sheet.getByRole("button", {name: "Vrati stol"}).click();
  await expect(sheet).toBeHidden();
  // no table of the Kolo is special any more
  await expect(states).toHaveCount(0);

  const round = await db.round.findUniqueOrThrow({where: {id: table.id}, include: {matches: true}});
  expect([round.attendance, round.attendance_by, round.open, round.matches.length]).toEqual(["PRESENT", world.accounts.organizer.id, true, 0]);
  const entries = await db.tournamentTeam.findMany({where: {tournament_id: t.id, team_id: {in: [table.team1.id, table.team2.id]}}});
  expect(entries.map((e) => [e.excluded_at, e.active])).toEqual([
    [null, true],
    [null, true],
  ]);
  const bans = await db.signupBan.findMany({where: {tournament_id: t.id, team_id: {in: [table.team1.id, table.team2.id]}}});
  expect(bans.map((b) => [b.lifted_at != null, b.lifted_by])).toEqual([
    [true, world.accounts.organizer.id],
    [true, world.accounts.organizer.id],
  ]);
  await healthy(page);
});

test("the organizer's Kolo shows Vrijeme kola: running from its publishing, then how long it lasted once its last table closed", async ({as, own, organizer, db, healthy}) => {
  // Treseta's own (BELA_SYNC.md · Turniri, Vrijeme kola): the timer runs from the Kolo's publishing to its last table's
  // close (a match's end, or a no-show or a skip), on the Kolo's screen as a chip
  const t = await own({teams: 4, kolo1: true});
  const ids = (await koloTables(db, t.id, 1)).map((x) => x.id);
  // the Kolo went out 7 minutes ago: nothing is skipped before 10
  const out = await tableOutFor(db, organizer, t.id, ids, 7);
  const page = await as("organizer");
  await page.goto(`/turniri/${t.id}/upravljanje?view=kola&kolo=1`);
  await expect(page.getByRole("heading", {name: "Kolo 1", level: 1})).toBeVisible();
  const timer = page.getByRole("main").getByRole("timer");
  await expect(timer).toHaveAccessibleName(new RegExp(`^Kolo traje 7:\\d{2}, od ${zagrebClock(out)}$`));
  await expect(timer).toHaveText(/^7:\d{2}$/);

  // both tables with no game and no answer at 10 minutes: skipped, so the Kolo is over at that moment
  const wentOut = await tableOutFor(db, organizer, t.id, ids, 11);
  const closed = await db.round.findMany({where: {id: {in: ids}}});
  expect(closed.map((r) => r.attendance)).toEqual(["SKIPPED", "SKIPPED"]);
  const end = new Date(Math.max(...closed.map((r) => r.attendance_at!.getTime())));
  const minutes = Math.round((end.getTime() - wentOut.getTime()) / 60_000);
  expect(minutes).toBe(11);
  await page.reload();
  await expect(timer).toHaveAccessibleName(`Kolo je trajalo ${minutes} min, ${zagrebClock(wentOut)} – ${zagrebClock(end)}`);
  await expect(timer).toHaveText(`Trajalo ${minutes} min`);
  await healthy(page);
});

test("the organizer opens a table of their Kolo 1, confirms Tko igra and enters a hand on the scorepad", async ({as, own, db, healthy}) => {
  // Bela #83 (f0a8b44): managesRound lets the tournament's organizer through Tko igra to the scorepad
  const t = await own({teams: 4, kolo1: true});
  const [table] = await koloTables(db, t.id, 1);
  const page = await as("organizer");
  await page.goto(`/turniri/${t.id}/upravljanje?view=kola&kolo=1`);
  await page.getByRole("link", {name: new RegExp(`^Stol ${table.table}: ${escape(table.team1.name)} 0, `)}).click();

  await expect(page.getByRole("heading", {name: "Tko igra ovu rundu?"})).toBeVisible();
  const start = page.getByRole("button", {name: "Potvrdi i počni"});
  await expect(start).toBeEnabled();
  await start.click();

  // the admin's phone scorepad of this table; the first hand starts the match: 7 for the first team, the other 4 of 11
  await expect(page).toHaveURL(new RegExp(`/turniri/${t.id}/stol/${table.id}`));
  await enterHand(page, {team: table.team1.name, points: 7});
  await expect(handRow(page, 1)).toHaveAccessibleName(/^Igra 1: 7 prema 4, ukupno 7 prema 4, razlika 3/);
  const match = await db.ongoingMatch.findFirstOrThrow({where: {round_id: table.id}, include: {results: true}});
  expect([match.player_pair1_score, match.player_pair2_score, match.results.length]).toEqual([7, 4, 1]);
  await healthy(page);
});

test("the scorepad's routes take the organizer's hands on a table of their own tournament: Upiši igru and Ispravi", async ({own, organizer, db}) => {
  const t = await own({teams: 4, kolo1: true});
  const [table] = await koloTables(db, t.id, 1);
  // Upiši igru: a hand of 11, 7 : 4 with a zvanje of 3 for the first team; the first hand starts the table's match
  const added = await organizer.post(`/api/admin/tables/${table.id}/hands`, {
    data: {target: {kind: "ongoing"}, hand: {custom: false, points1: 7, points2: 4, zvanja1: {3: 1, 4: 0}}},
  });
  expect(added.status(), `Upiši igru: ${await added.text()}`).toBe(201);
  const match = await db.ongoingMatch.findFirstOrThrow({where: {round_id: table.id}, include: {results: true}});
  expect([match.player_pair1_score, match.player_pair2_score, match.results.length]).toEqual([10, 4, 1]);

  // Ispravi: the same hand, now 2 : 9 without zvanja
  const hand = match.results[0].result_id;
  const corrected = await organizer.put(`/api/admin/hands/ongoing/${hand}`, {data: {custom: false, points1: 2, points2: 9}});
  expect(corrected.status(), `Ispravi: ${await corrected.text()}`).toBe(200);
  const after = await db.ongoingMatch.findUniqueOrThrow({where: {id: match.id}, include: {results: true}});
  expect([after.player_pair1_score, after.player_pair2_score, after.results.map((r) => [r.result_id, r.team1_game_points, r.team2_game_points, r.team1_zvanja3])]).toEqual([2, 9, [[hand, 2, 9, 0]]]);
});
