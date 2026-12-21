// Početna on the phone in its three statuses (REDESIGN_PLAN.md package 2, DECISIONS 109): 1 for a guest (Trešeta blok,
// Natjecanja, Sljedeća natjecanja), 2 for a player signed up for something coming (a blue card per competition,
// then Sljedeća natjecanja), 3 while one of the player's competitions is played (its blue box on top). The old switch
// Turniri · Liga, the tiles, the Burza card and the sponsors are gone.
import {expect, test} from "../../helpers/fixtures";
import {ONBOARDED, type Db} from "../../helpers/db";
import type {World} from "../../helpers/world";
import type {Locator, Page} from "@playwright/test";

// what no status has any more
// a finger drawn sideways across the element by dx px (the touch events a phone sends)
async function swipe(page: Page, el: Locator, dx: number) {
  const box = (await el.boundingBox())!;
  const x = box.x + box.width / 2 - dx / 2;
  const y = box.y + Math.min(60, box.height / 2);
  await el.dispatchEvent("touchstart", {touches: [{identifier: 1, clientX: x, clientY: y}], changedTouches: [{identifier: 1, clientX: x, clientY: y}]});
  await el.dispatchEvent("touchend", {touches: [], changedTouches: [{identifier: 1, clientX: x + dx, clientY: y + 6}]});
}

async function expectNoOldParts(page: Page) {
  await expect(page.getByRole("tablist", {name: "Početna"})).toHaveCount(0);
  await expect(page.getByRole("navigation", {name: "Izbornik"})).toHaveCount(0);
  await expect(page.getByRole("link", {name: /^Burza igrača/})).toHaveCount(0);
  await expect(page.getByRole("region", {name: /[Ss]ponzor/})).toHaveCount(0);
}

test("gostova Početna je stanje 1: Trešeta blok, Natjecanja i sljedeća natjecanja; kartica Natjecanja i Sva vode na Natjecanja", async ({as, db, world, healthy}) => {
  const page = await as("guest");
  await page.goto("/");
  // the card under Trešeta blok is a link to Natjecanja (the user, 30.11.), not the tab bar's Natjecanja
  const competitions = page.getByRole("link", {name: /^Natjecanja\s*Igraj za rejting na turnirima i u ligama\.$/});
  await expect(competitions).toBeVisible();
  await expect(page.getByRole("region", {name: "Tvoja natjecanja"})).toHaveCount(0);
  await expectNoOldParts(page);

  // the seed has tournaments with open sign-ups and leagues the guest isn't in (answer 30): three rows at most; a
  // league's row has no Prijavi and opens its standings (answer 21), a tournament's has Prijavi and opens that tournament
  const next = page.getByRole("region", {name: "Sljedeća natjecanja"});
  await expect(next).toBeVisible();
  const rows = next.getByRole("listitem");
  await expect(rows.first()).toBeVisible();
  // the leagues' nights come in after the tournaments (a read per league), so the rows are read in one go once the
  // page has settled; a league row is there when one of the seed's nights has its time and place (answer 33)
  const leagues = new Map(Object.values(world.leagues).map((l) => [l.name, l.id]));
  const read = () => next.getByRole("list").getByRole("link").evaluateAll((ls) => ls.map((l) => ({name: l.getAttribute("aria-label") ?? "", href: l.getAttribute("href") ?? ""})));
  await page.waitForLoadState("networkidle");
  // three rows at most, also once the leagues' nights are in (answer 33: every night with time and place is a candidate)
  expect(await rows.count()).toBeLessThanOrEqual(3);
  for (const row of await read()) {
    const title = row.name.split(", ")[0];
    if (leagues.has(title)) {
      expect(row.name, title).not.toMatch(/, Prijavi$/);
      expect(row.href, title).toBe(`/league/${leagues.get(title)}/standings`);
    } else {
      expect(row.name, title).toMatch(/, Prijavi$/);
      expect(row.href, title).toMatch(/^\/turniri\/\d+$/);
    }
  }
  await healthy(page);
  const firstTournament = next.getByRole("link", {name: /, Prijavi$/}).first();
  const title = ((await firstTournament.getAttribute("aria-label")) ?? "").split(", ")[0];
  const t = await db.tournament.findFirstOrThrow({where: {tournament_name: title}});
  await firstTournament.click();
  await expect(page).toHaveURL(new RegExp(`/turniri/${t.tournament_id}$`));
  await page.goBack();

  await next.getByRole("link", {name: "Sva"}).click();
  await expect(page).toHaveURL(/\/natjecanja$/);
  await page.goBack();
  await competitions.click();
  await expect(page).toHaveURL(/\/natjecanja$/);
  await page.goBack();
  await page.getByRole("link", {name: "Trešeta blok"}).click();
  await expect(page).toHaveURL(/\/blok$/);
});

test("kad nema nijednog sljedećeg natjecanja, Sljedeća natjecanja ostaje s naslovom, Sva i karticom Nema nadolazećih natjecanja", async ({as, healthy}) => {
  const page = await as("guest");
  // no tournament and no league: nothing to list (the seed always has some, so the two lists are answered empty)
  await page.route((url) => url.pathname === "/api/tournaments" || url.pathname === "/api/leagues", (route) => route.fulfill({json: []}));
  await page.goto("/");
  const next = page.getByRole("region", {name: "Sljedeća natjecanja"});
  await expect(next).toBeVisible();
  const empty = next.getByRole("region", {name: "Nema nadolazećih natjecanja"});
  await expect(empty).toBeVisible();
  await expect(empty).toContainText("Ni jednog na koje nisi prijavljen.");
  await expect(next.getByRole("listitem")).toHaveCount(0);
  await healthy(page);
  await next.getByRole("link", {name: "Sva"}).click();
  await expect(page).toHaveURL(/\/natjecanja$/);
});

// the calendar day and the minute of the day in Zagreb
function zagrebNow(): {date: string; minute: number} {
  const parts = new Intl.DateTimeFormat("en-CA", {timeZone: "Europe/Zagreb", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23"}).formatToParts(new Date());
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  return {date: `${part("year")}-${part("month")}-${part("day")}`, minute: Number(part("hour")) * 60 + Number(part("minute"))};
}

// a player of the team, onboarded, whose teams play nothing else tonight (no other league's night, nothing in the live
// tournament): their Početna is status 2 with this league's card; strict: in no other league at all
async function playerOf(db: Db, world: World["catalog"], teamIds: number[], strict = true) {
  const arrival = world.leagues.arrival;
  const tonight = Object.values(world.leagues).filter((l) => l.id !== arrival.id && l.tonight === arrival.tonight).map((l) => l.id);
  return db.player.findFirstOrThrow({
    where: {
      ...ONBOARDED,
      teamPlayers: {some: {team_id: {in: teamIds}}},
      NOT: [
        {teamPlayers: {some: {team: {leagueTeams: {some: {league_id: strict ? {not: arrival.id} : {in: tonight}}}}}}},
        {teamPlayers: {some: {team: {tournamentTeams: {some: {tournament_id: world.tournaments.live.id}}}}}},
      ],
    },
    orderBy: {id: "asc"},
  });
}

test("igrač prijavljen za večerašnju večer lige ima prije njenog prvog kola stanje 2: večerašnju karticu s Potvrdom dolaska bez Pozovi ekipu i bez datuma, i sljedeća natjecanja", async ({as, db, world, healthy}) => {
  // the seed's team of the Tu smo league (tonight at 20:00, no Kolo yet) that hasn't said it came
  const player = await playerOf(db, world, [world.teams.arrivalNotHere.id]);
  const page = await as(player.username);
  await page.goto("/");
  const cards = page.getByRole("region", {name: "Tvoja natjecanja"});
  await expect(cards).toBeVisible();
  const tonight = cards.getByRole("region", {name: "Večeras"});
  await expect(tonight).toBeVisible();
  await expect(tonight).toContainText(world.leagues.arrival.name);
  // the league's card on the day (answers 24, 31): Potvrda dolaska takes Pozovi ekipu's place, the box of the hour
  // the test runs at (01 A): the button waits until 19:30 (Liga 4), Tu smo until 20:00 (Liga 5), then
  // Niste potvrdili dolazak with Tu smo · Želimo uskočiti (Liga 8); after midnight the night is still started
  const at = zagrebNow();
  const minute = at.date > world.leagues.arrival.tonight! ? 24 * 60 : at.minute;
  test.skip([19 * 60 + 30, 20 * 60].some((m) => Math.abs(minute - m) <= 1), "a minute from 19:30 or 20:00 the box may change while the test reads it");
  const box = tonight.getByRole("region", {name: "Potvrda dolaska"});
  if (minute < 19 * 60 + 30) {
    await expect(box.getByRole("heading")).toHaveText("Potvrda dolaska od 19:30");
    await expect(box.getByRole("button", {name: "Tu smo", exact: true})).toBeDisabled();
  } else if (minute < 20 * 60) {
    await expect(box.getByRole("heading")).toHaveText("Potvrdite dolazak do 20:00");
    await expect(box.getByRole("button", {name: "Tu smo", exact: true})).toBeEnabled();
  } else {
    await expect(box.getByRole("heading")).toHaveText("Niste potvrdili dolazak");
    await expect(box.getByRole("button", {name: "Tu smo · Želimo uskočiti"})).toBeEnabled();
  }
  await expect(tonight.getByRole("region", {name: "Pozovi ekipu"})).toHaveCount(0);
  // no date on the day: only a card that looks ahead has it, with its Raspored (canvas Plave kartice, DECISIONS 136)
  await expect(tonight.getByRole("link", {name: /^Raspored, /})).toHaveCount(0);
  await expect(page.getByRole("region", {name: "Sljedeća natjecanja"})).toBeVisible();
  await expectNoOldParts(page);
  await healthy(page);
});

test("ekipa koja je potvrdila dolazak večeras prije prvog kola vidi Krećemo uskoro s Odlazimo ispod, koji pita prije", async ({as, db, world, healthy}) => {
  // a team the seed marked here in the Tu smo league (no Kolo yet tonight): the table's card that waits (01 A, Turnir 9c)
  const night = new Date(`${world.leagues.arrival.tonight}T00:00:00.000Z`);
  const here = await db.leagueArrival.findMany({where: {league_id: world.leagues.arrival.id, night, left_at: null}, orderBy: {team_id: "asc"}});
  // its players may play in the seed's other leagues too, on other nights (more cards to swipe): only not tonight
  const player = await playerOf(db, world, here.map((a) => a.team_id), false);
  const page = await as(player.username);
  await page.goto("/");
  const cards = page.getByRole("region", {name: "Tvoja natjecanja"});
  const soon = cards.getByRole("region", {name: "Krećemo uskoro"});
  await expect(soon).toBeVisible();
  await expect(soon).toContainText("STOL ?");
  await expect(soon).toContainText("Dolazak potvrđen");
  await expect(soon.getByRole("heading", {name: "Krećemo uskoro"})).toBeVisible();
  await expect(cards.getByRole("region", {name: "Večeras"})).toHaveCount(0);
  await healthy(page);

  // Odlazimo under it, in the same slide, asks first (the test leaves the seed's arrival as it is)
  await cards.getByRole("button", {name: "Odlazimo", exact: true}).click();
  // before 20:00 it only takes the confirmation back, after it the team leaves (after midnight the night is started)
  const at = zagrebNow();
  const minute = at.date > world.leagues.arrival.tonight! ? 24 * 60 : at.minute;
  test.skip(Math.abs(minute - 20 * 60) <= 1, "a minute from 20:00 the sheet may change while the test reads it");
  const sheet = page.getByRole("dialog", {name: "Odlazite?"});
  await expect(sheet).toContainText(minute < 20 * 60 ? "Potvrda dolaska se poništava." : "Ekipa ne ulazi u iduća kola večeras.");
  await sheet.getByRole("button", {name: "Odustani"}).click();
  await expect(sheet).toHaveCount(0);
  await expect(soon).toBeVisible();
});

test("igrač čiji se stol igra ima stanje 3: stol na vrhu, pa Poredak i kola otvoreni na kolu koje se igra, s Vašim mjestom na poretku", async ({as, db, world, healthy}) => {
  // the seed's player plays tonight in the current league, its table already started
  const page = await as("player");
  const team = await db.team.findUniqueOrThrow({where: {team_id: world.accounts.player.teams[0]}});
  await page.goto("/");
  await expect(page.getByRole("button", {name: /^STOL \d+ .*(Nastavi|Započni) igru$/})).toBeVisible();
  await expect(page.getByRole("region", {name: "Tvoja natjecanja"})).toHaveCount(0);
  await expect(page.getByRole("region", {name: "Sljedeća natjecanja"})).toHaveCount(0);
  await expectNoOldParts(page);

  // package 2b: the league's pills, open on the Kolo being played; the player's table first, with Nastavi igru on it
  const pills = page.getByRole("region", {name: "Liga"}).getByRole("tablist", {name: "Poredak i kola"});
  await expect(pills.getByRole("tab", {name: "Ukupni poredak"})).toBeVisible();
  await expect(pills.getByRole("tab", {name: "Dnevni poredak"})).toBeVisible();
  // the seed's table of the player is in the night's Kolo being played, its first match under way: Nastavi igru
  const table = await db.round.findUniqueOrThrow({where: {id: world.tables.playerTonight.roundId}});
  // the pill names the night's Kolo at the team's place (its place among tonight's Kola there), not the season's round
  // number (DECISIONS 110, 118)
  const tonight = await db.round.findMany({
    where: {leagueRounds: {some: {league_id: world.leagues.current.id}}, round_date: table.round_date, status: "PUBLISHED", location_slot: table.location_slot},
    select: {round_number: true},
    distinct: ["round_number"],
    orderBy: {round_number: "asc"},
  });
  const koloName = `Kolo ${tonight.findIndex((r) => r.round_number === table.round_number) + 1}`;
  expect(koloName, "a night's Kolo is numbered from 1").not.toBe(`Kolo ${table.round_number}`);
  await expect(pills.getByRole("tab", {selected: true})).toHaveText(koloName);
  // the night's many Kola make the strip wider than the screen: the open Kolo's pill is scrolled into it, sideways
  await expect(pills.getByRole("tab", {selected: true})).toBeInViewport({ratio: 1});
  const kolo = page.getByRole("tabpanel", {name: koloName});
  const first = kolo.getByRole("listitem").first();
  await expect(first).toContainText(team.team_name);
  // the box on top says Nastavi igru, so the table has no pill: the cream card marks it (no "Vaš stol", user 7.12.); the
  // button still names what a tap does
  await expect(first).toHaveAttribute("aria-current", "true");
  await expect(first).not.toContainText("Vaš stol");
  await expect(first.getByRole("button", {name: /\. Nastavi igru$/})).toBeVisible();
  // under the box Odlazimo nakon ovog kola, which asks first
  await page.getByRole("button", {name: "Odlazimo nakon ovog kola"}).click();
  const sheet = page.getByRole("dialog", {name: "Odlazite nakon ovog kola?"});
  await expect(sheet).toContainText("Ovaj meč igrate do kraja, a u iduće kolo ne ulazite.");
  await sheet.getByRole("button", {name: "Odustani"}).click();
  await expect(sheet).toHaveCount(0);
  // every other table opens its Pregled stola
  const other = kolo.getByRole("link", {name: /Otvori stol$/}).first();
  await expect(other).toHaveAttribute("href", new RegExp(`^/league/${world.leagues.current.id}/daily-standings/table/\\d+$`));
  await healthy(page);

  // the standings, with the player's team on top as Vaše mjesto; Ukupni poredak's top three are trophies (PocS3cU)
  for (const name of ["Ukupni poredak", "Dnevni poredak"]) {
    await pills.getByRole("tab", {name}).click();
    await expect(pills.getByRole("tab", {name})).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("region", {name: "Vaše mjesto"})).toContainText(team.team_name);
    await expect(page.getByRole("list", {name}).getByRole("img", {name: "1. mjesto"})).toHaveCount(name === "Ukupni poredak" ? 1 : 0);
    await healthy(page);
  }

  // a swipe across the panel opens the next pill leftwards and the one before rightwards (answer 5)
  const all = pills.getByRole("tab");
  await expect(pills.getByRole("tab", {selected: true})).toHaveText("Dnevni poredak");
  await swipe(page, page.getByRole("tabpanel", {name: "Dnevni poredak"}), -200);
  await expect(pills.getByRole("tab", {selected: true})).toHaveText((await all.nth(2).textContent())!);
  await swipe(page, page.getByRole("tabpanel").first(), 200);
  await expect(pills.getByRole("tab", {selected: true})).toHaveText("Dnevni poredak");

  // the player's own table goes on with the game from the panel: its match's board
  await pills.getByRole("tab", {name: koloName}).click();
  // tapped on its pill (top right): a team's name on the card is that team's own link
  const go = first.getByRole("button", {name: /\. Nastavi igru$/});
  await go.click({position: {x: (await go.boundingBox())!.width - 40, y: 20}});
  await expect(page).toHaveURL(new RegExp(`/ongoing-match/${world.tables.playerTonight.matchId}$`));
});
