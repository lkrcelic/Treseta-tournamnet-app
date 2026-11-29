// Početna's tournament card on the phone, the same blue card as the league's (Claude Design 01 A · sve plave kartice,
// DECISIONS 117): before the day the team with Prijavljeni or Lista čekanja, Lokacija with Okupljanje od and the round
// Otvori u kartama, and Pozovi društvo (Turnir 2, 3); on the day Turnir danas with Potvrda dolaska instead (Liga 4,
// Turnir 4), Potvrđujemo dolazak turning the card into Krećemo uskoro (Liga 5b, Turnir 9c), and after the start Niste
// potvrdili dolazak with Tu smo · Želimo uskočiti (Turnir 6, Liga 8b). Each test makes its own tournament (removed after
// it) for a team in no league, so nothing else is on its Početna.
import {expect, type Page} from "@playwright/test";
import type {Db} from "../../helpers/db";
import {addTeams, day, escape, markArrived, pickTeams, runClock, test, type Entry} from "../../helpers/c3";

// free teams with a phone whose players are in no league: their Početna has only this tournament's card to show
async function teamsInNoLeague(db: Db, n: number): Promise<Entry[]> {
  const leagueTeams = new Set((await db.leagueTeam.findMany({select: {team_id: true}})).map((t) => t.team_id));
  const free = await pickTeams(db, 40, {phones: 40}).catch(() => pickTeams(db, 10, {phones: 10}));
  const teams = free.filter((t) => !leagueTeams.has(t.id)).slice(0, n);
  expect(teams.length, `${n} free teams in no league`).toBe(n);
  return teams;
}

// a place of the seed's with a map link (Lokacije)
// this tournament's card among the player's (a seeded tournament may be one of them): the one its name's link is in
const cardOf = (page: Page, title: string, name: string) =>
  page.getByRole("region", {name: "Tvoja natjecanja"}).getByRole("region", {name: title}).filter({has: page.getByRole("link", {name: `${title}: ${name}`})});

const placeWithMap = (db: Db) => db.location.findFirstOrThrow({where: {url: {startsWith: "https://"}}, orderBy: {location_id: "asc"}});

test("turnir koji dolazi: ekipa s Prijavljeni, Lokacija s Okupljanjem i Otvori u kartama, Pozovi društvo bez Potvrde dolaska, a kartica otvara turnir", async ({as, db, admin, tournaments, healthy}) => {
  const [team] = await teamsInNoLeague(db, 1);
  const place = await placeWithMap(db);
  const t = await tournaments.make({name: "Kup na Početnoj", date: day(5), location_id: place.location_id});
  await addTeams(admin, t.id, [team]);

  const page = await as(team.phone!);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  const card = cardOf(page, "Sljedeći turnir", t.name);
  await expect(card).toBeVisible();
  await expect(card.getByRole("link", {name: `Sljedeći turnir: ${t.name}`})).toHaveAttribute("href", `/turniri/${t.id}`);
  await expect(card).toContainText("3 kola · 1 partija po kolu");
  // the team's row: its initials, the name and the Prijavljeni chip (Turnir 2)
  await expect(card).toContainText(new RegExp(`${escape(team.name)}\\s*Prijavljeni`));
  // Lokacija: the time and the place, Okupljanje od under it (no address), and the round Otvori u kartama
  await expect(card).toContainText(`23:59 · ${place.name}`);
  await expect(card).toContainText("Okupljanje od 23:58");
  if (place.address) await expect(card).not.toContainText(place.address);
  await expect(card.getByRole("link", {name: "Otvori u kartama"})).toHaveAttribute("href", place.url!);
  await expect(card.getByRole("link", {name: /^Karta/})).toHaveCount(0);
  // Potvrda dolaska comes only on the tournament's day (the old card had it, with a disabled Tu smo)
  await expect(card.getByText(/Potvrda dolaska/)).toHaveCount(0);
  await expect(card.getByRole("button", {name: /Tu smo|Potvrđujemo dolazak/})).toHaveCount(0);
  await healthy(page);

  const invite = card.getByRole("region", {name: "Pozovi društvo"});
  await expect(invite.getByRole("button", {name: "Podijeli turnir"})).toBeVisible();
  await invite.getByRole("button", {name: "Kopiraj poveznicu"}).click();
  await expect(invite.getByRole("status")).toHaveText("Poveznica je kopirana.");
  await expect(page).toHaveURL(/\/$/);
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(new URL(`/turniri/${t.id}`, page.url()).href);

  // a tap anywhere else on the card opens the tournament too
  await card.getByText("Prijavljeni", {exact: true}).click();
  await expect(page).toHaveURL(new RegExp(`/turniri/${t.id}$`));
});

test("turnir na listi čekanja: kartica kaže Lista čekanja i pokazuje lokaciju kao i inače", async ({as, db, admin, tournaments, healthy}) => {
  const [team, first, other] = await teamsInNoLeague(db, 3);
  const place = await placeWithMap(db);
  const t = await tournaments.make({name: "Pun kup na Početnoj", date: day(5), location_id: place.location_id, max_teams: 2});
  await addTeams(admin, t.id, [first, other, team]);
  const entry = await db.tournamentTeam.findUniqueOrThrow({where: {tournament_id_team_id: {tournament_id: t.id, team_id: team.id}}});
  expect(entry.status, "the third team of two places waits").toBe("WAITING");

  const page = await as(team.phone!);
  await page.goto("/");
  const card = cardOf(page, "Sljedeći turnir", t.name);
  await expect(card).toContainText(new RegExp(`${escape(team.name)}\\s*Lista čekanja`));
  // the waiting team sees where it is played too (Turnir 3: "Lokacija dodana")
  await expect(card).toContainText(`23:59 · ${place.name}`);
  await expect(card.getByRole("link", {name: "Otvori u kartama"})).toBeVisible();
  await expect(card.getByRole("region", {name: "Pozovi društvo"})).toBeVisible();
  await healthy(page);
});

test("na dan turnira kartica je Turnir danas, s Potvrdom dolaska od okupljanja i gumbom koji čeka, bez Pozovi društvo", async ({as, db, admin, tournaments, healthy}) => {
  const [team] = await teamsInNoLeague(db, 1);
  const t = await tournaments.make({name: "Kup danas na Početnoj", date: day()});
  await addTeams(admin, t.id, [team]);

  const page = await as(team.phone!);
  await page.goto("/");
  const card = cardOf(page, "Turnir danas", t.name);
  await expect(card).toBeVisible();
  await expect(card.getByRole("link", {name: `Turnir danas: ${t.name}`})).toBeVisible();
  // before its window opens (23:58) the box says when, and its button waits (Liga 4)
  const box = card.getByRole("region", {name: "Potvrda dolaska"});
  await expect(box.getByRole("heading", {name: "Potvrda dolaska od 23:58"})).toBeVisible();
  await expect(box.getByRole("button", {name: "Potvrđujemo dolazak"})).toBeDisabled();
  await expect(card.getByRole("region", {name: "Pozovi društvo"})).toHaveCount(0);
  await healthy(page);
});

test("Potvrđujemo dolazak u prozoru potvrde: gumb se stisne, kartica postaje Krećemo uskoro s Odlazimo ispod, a Odlazimo prije početka vraća potvrdu", async ({as, db, admin, tournaments, healthy}) => {
  const [team] = await teamsInNoLeague(db, 1);
  const t = await tournaments.make({name: "Kup s potvrdom na Početnoj", date: day(), gathering_time: "00:00", start_time: "23:59"});
  await addTeams(admin, t.id, [team]);

  const page = await as(team.phone!);
  await page.goto("/");
  const card = cardOf(page, "Turnir danas", t.name);
  const box = card.getByRole("region", {name: "Potvrda dolaska"});
  await expect(box.getByRole("heading", {name: "Potvrdite dolazak do 23:59"})).toBeVisible();
  // the team's chip has the empty circle until it confirms (Turnir 4)
  await expect(card).toContainText(new RegExp(`${escape(team.name)}\\s*Prijavljeni`));
  await healthy(page);

  // the press: the button stays pressed (busy) until the card turns, about two seconds later (Liga 5b)
  const confirm = box.getByRole("button", {name: "Potvrđujemo dolazak"});
  await confirm.click();
  await expect(confirm).toHaveAttribute("aria-busy", "true");
  const soon = page.getByRole("region", {name: "Tvoja natjecanja"}).getByRole("region", {name: "Krećemo uskoro"});
  await expect(soon).toBeVisible({timeout: 10_000});
  await expect(soon).toContainText("STOL ?");
  await expect(soon).toContainText("Dolazak potvrđen");
  await expect(soon).toContainText("Čim organizator objavi kolo, ovdje vidite svoj stol i protivnika.");
  await expect(soon.getByRole("heading", {name: "Krećemo uskoro"})).toBeVisible();
  const entry = await db.tournamentTeam.findUniqueOrThrow({where: {tournament_id_team_id: {tournament_id: t.id, team_id: team.id}}});
  expect(entry.arrived_at, "Tu smo is saved").not.toBeNull();
  await healthy(page);

  // Odlazimo under it asks first; before the start it takes the confirmation back (Ipak otkazujemo)
  await page.getByRole("button", {name: "Odlazimo", exact: true}).click();
  const sheet = page.getByRole("dialog", {name: "Odlazite?"});
  await sheet.getByRole("button", {name: "Odlazimo"}).click();
  await expect(sheet).toHaveCount(0);
  await expect(card.getByRole("heading", {name: "Potvrdite dolazak do 23:59"})).toBeVisible();
  const back = await db.tournamentTeam.findUniqueOrThrow({where: {tournament_id_team_id: {tournament_id: t.id, team_id: team.id}}});
  expect(back.arrived_at, "the confirmation is taken back").toBeNull();
});

test("nakon početka bez potvrde: Niste potvrdili dolazak i Tu smo · Želimo uskočiti, koji ekipu vraća u turnir i karticu pretvara u Krećemo uskoro", async ({as, db, admin, tournaments, healthy}) => {
  const [team, here] = await teamsInNoLeague(db, 2);
  const t = await tournaments.make({name: "Kup bez potvrde na Početnoj", date: day(), gathering_time: "00:00", start_time: "23:59"});
  await addTeams(admin, t.id, [team, here]);
  await markArrived(admin, t.id, [here]);
  // Početak: the start time has come (moved to 00:00); the admin's read runs the switch, the unconfirmed team is out
  await db.tournament.update({where: {tournament_id: t.id}, data: {gathering_time: null, start_time: "00:00"}});
  await runClock(admin, t.id);
  const out = await db.tournamentTeam.findUniqueOrThrow({where: {tournament_id_team_id: {tournament_id: t.id, team_id: team.id}}});
  expect(out.active, "the team that didn't confirm is Neaktivna").toBe(false);

  const page = await as(team.phone!);
  await page.goto("/");
  const card = cardOf(page, "Turnir danas", t.name);
  const box = card.getByRole("region", {name: "Potvrda dolaska"});
  await expect(box.getByRole("heading", {name: "Niste potvrdili dolazak"})).toBeVisible();
  await healthy(page);

  // the press turns the button cream while it sends (Liga 8a), then the card is the next one (8b): before Kolo 1 the
  // team is in again, so Krećemo uskoro
  const join = box.getByRole("button", {name: "Tu smo · Želimo uskočiti"});
  await join.click();
  await expect(join).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("region", {name: "Tvoja natjecanja"}).getByRole("region", {name: "Krećemo uskoro"})).toBeVisible({timeout: 10_000});
  const back = await db.tournamentTeam.findUniqueOrThrow({where: {tournament_id_team_id: {tournament_id: t.id, team_id: team.id}}});
  expect([back.active, back.arrived_at != null], "the team plays from the next Kolo").toEqual([true, true]);
  await healthy(page);
});
