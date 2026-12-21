// Početna's tournament card on the phone, the same blue card as the league's (Claude Design 01 A · sve plave kartice,
// DECISIONS 117, sized and trimmed by the canvas Plave kartice, DECISIONS 136): before the day the date, the team with
// Prijavljeni or Lista čekanja, the place with Okupljanje od and the round Otvori u kartama, and Pozovi ekipu (Turnir 2,
// 3); on the day Turnir danas without the date, with Potvrda dolaska instead (Liga 4, Turnir 4), Tu smo turning the
// card into Krećemo uskoro (Liga 5b, Turnir 9c), and after the start Niste potvrdili dolazak with Tu smo · Želimo
// uskočiti (Turnir 6, Liga 8b); once the team's table of the last Kolo is played, Kraj turnira with its numbers. Each
// test makes its own tournament (removed after it) for teams in no league, so nothing else is on its Početna.
import {expect, type Page} from "@playwright/test";
import type {Db} from "../../helpers/db";
import {formatChange} from "@/app/_lib/ui/ratings";
import {addTeams, day, escape, freeTeams, handsTo, makeReady, markArrived, pickTeams, playTable, publishNextKolo, runClock, test, type Entry} from "../../helpers/c3";
import {nameOnCard} from "../../helpers/cardName";

// free teams with a phone whose players are in no league: their Početna has only this tournament's card to show
async function teamsInNoLeague(db: Db, n: number): Promise<Entry[]> {
  const leagueTeams = new Set((await db.leagueTeam.findMany({select: {team_id: true}})).map((t) => t.team_id));
  const among = (await db.team.findMany({select: {team_id: true}})).map((t) => t.team_id).filter((id) => !leagueTeams.has(id));
  return pickTeams(db, n, {phones: n, among});
}

// a place of the seed's with a map link (Lokacije)
// this tournament's card among the player's (a seeded tournament may be one of them): the one its name's link is in
const cardOf = (page: Page, title: string, name: string) =>
  page.getByRole("region", {name: "Tvoja natjecanja"}).getByRole("region", {name: title}).filter({has: page.getByRole("link", {name: `${title}: ${name}`})});

const placeWithMap = (db: Db) => db.location.findFirstOrThrow({where: {url: {startsWith: "https://"}}, orderBy: {location_id: "asc"}});

test("turnir koji dolazi: datum, ekipa s Prijavljeni, mjesto s Okupljanjem i Otvori u kartama, Pozovi ekipu bez Potvrde dolaska, a kartica otvara turnir, osim imena ekipe koje otvara ekipu", async ({as, db, admin, tournaments, healthy}) => {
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
  // the date, before the day only; no line of the format above the name (canvas Plave kartice)
  await expect(card).toContainText(/(pon|uto|sri|čet|pet|sub|ned) \d{1,2}\. \d{1,2}\./);
  await expect(card).not.toContainText("3 kola");
  // the team's row: its initials, the name and the Prijavljeni pill (Turnir 2)
  await expect(card).toContainText(new RegExp(`${escape(team.name)}\\s*Prijavljeni`));
  // the place's row (Lokacija for screen readers, no heading): the time and the place, Okupljanje od under it (no
  // address), and the round Otvori u kartama
  await expect(card.getByRole("group", {name: "Lokacija"})).toContainText(place.name);
  await expect(card).toContainText(`23:59 · ${place.name}`);
  await expect(card).toContainText("Okupljanje od 23:58");
  if (place.address) await expect(card).not.toContainText(place.address);
  await expect(card.getByRole("link", {name: "Otvori u kartama"})).toHaveAttribute("href", place.url!);
  await expect(card.getByRole("link", {name: /^Karta/})).toHaveCount(0);
  // Potvrda dolaska comes only on the tournament's day (the old card had it, with a disabled Tu smo)
  await expect(card.getByText(/Potvrda dolaska/)).toHaveCount(0);
  await expect(card.getByRole("button", {name: /Tu smo/})).toHaveCount(0);
  await healthy(page);

  const invite = card.getByRole("region", {name: "Pozovi ekipu"});
  await expect(invite.getByRole("button", {name: "Podijeli turnir"})).toBeVisible();
  await invite.getByRole("button", {name: "Kopiraj poveznicu"}).click();
  await expect(invite.getByRole("status")).toHaveText("Poveznica je kopirana.");
  await expect(page).toHaveURL(/\/$/);
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(new URL(`/turniri/${t.id}`, page.url()).href);

  // a tap anywhere else on the card opens the tournament too
  await card.getByText("Prijavljeni", {exact: true}).click();
  await expect(page).toHaveURL(new RegExp(`/turniri/${t.id}$`));

  // but the team's name opens the team's page, not the tournament
  await page.goto("/");
  await card.getByRole("link", {name: team.name, exact: true}).click();
  await expect(page).toHaveURL(new RegExp(`/teams/${team.id}$`));
  await expect(page.getByRole("heading", {name: team.name, level: 1})).toBeVisible();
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
  await expect(card.getByRole("region", {name: "Pozovi ekipu"})).toBeVisible();
  await healthy(page);
});

test("na dan turnira kartica je Turnir danas bez datuma, s Potvrdom dolaska od okupljanja i gumbom koji čeka, bez Pozovi ekipu", async ({as, db, admin, tournaments, healthy}) => {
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
  await expect(box.getByRole("button", {name: "Tu smo", exact: true})).toBeDisabled();
  await expect(card.getByRole("region", {name: "Pozovi ekipu"})).toHaveCount(0);
  await expect(card).not.toContainText(/(pon|uto|sri|čet|pet|sub|ned) \d{1,2}\. \d{1,2}\./);
  await healthy(page);
});

test("Tu smo u prozoru potvrde: gumb se stisne, kartica postaje Krećemo uskoro s Odlazimo ispod, a Odlazimo prije početka vraća potvrdu", async ({as, db, admin, tournaments, healthy}) => {
  const [team] = await teamsInNoLeague(db, 1);
  const t = await tournaments.make({name: "Kup s potvrdom na Početnoj", date: day(), gathering_time: "00:00", start_time: "23:59"});
  await addTeams(admin, t.id, [team]);

  const page = await as(team.phone!);
  await page.goto("/");
  const card = cardOf(page, "Turnir danas", t.name);
  const box = card.getByRole("region", {name: "Potvrda dolaska"});
  await expect(box.getByRole("heading", {name: "Potvrdite dolazak do 23:59"})).toBeVisible();
  // the team's pill says it is signed up (no icon in it since the canvas Plave kartice)
  await expect(card).toContainText(new RegExp(`${escape(team.name)}\\s*Prijavljeni`));
  await healthy(page);

  // the press: the button stays pressed (busy) until the card turns, about two seconds later (Liga 5b)
  const confirm = box.getByRole("button", {name: "Tu smo", exact: true});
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

// Kraj turnira (canvas Plave kartice K04, DECISIONS 136): the team played its table of the last Kolo while the others
// still play, so its card says so: the team's numbers (Pobjede, Neriješeno, Porazi, Razlika), the player's rating change
// over the day, and Poredak turnira. One Kolo of two tables; our team wins its table 44 : 0 (Treseta: four hands of 11,
// Bela: 7 × 152 : 10). Treseta's generated world has fewer free teams in no league, so only our team is one of them and
// the other three are any free teams (Bela: four in no league, and the team of Stol 1).
test("kad ekipa odigra stol zadnjeg kola: Kraj turnira s brojkama ekipe, promjenom rejtinga i Poretkom turnira", async ({as, db, admin, tournaments, healthy}) => {
  const [me] = await teamsInNoLeague(db, 1);
  // freeTeams with me excluded: its players count as busy, so the four teams share no player
  const others = await freeTeams(db, 3, {exclude: [me.id], size: 2});
  expect(others, "3 other free teams").toHaveLength(3);
  const teams = [me, ...others];
  const t = await makeReady(tournaments.make, admin, teams, {name: "Kup do kraja na Početnoj", rounds: 1});
  const kolo = await publishNextKolo(admin, t.id);
  const tables = await db.round.findMany({where: {tournamentRounds: {some: {tournament_id: t.id}}, round_number: kolo}, orderBy: {table_number: "asc"}});
  const ours = tables.find((r) => r.team1_id === me.id || r.team2_id === me.id)!;
  const home = ours.team1_id === me.id;
  const player = me.players.find((p) => p.username === me.phone)!;
  // the phone's player is in the table's lineup (a team of three plays two, and the day's rating is theirs only)
  const {teams: lineup} = (await (await admin.get(`/api/rounds/${ours.id}/lineup`)).json()) as {teams: {id: number; selected: number[]}[]};
  const picked = lineup.map((x) => ({team_id: x.id, player_ids: x.id === me.id ? [player.id, ...x.selected.filter((id) => id !== player.id)].slice(0, 2) : x.selected}));
  const saved = await admin.put(`/api/rounds/${ours.id}/lineup`, {data: {teams: picked}});
  expect(saved.ok(), `Tko igra: ${await saved.text()}`).toBeTruthy();
  await playTable(admin, ours.id, [home ? handsTo(44, 0) : handsTo(0, 44)]);
  // the team's difference is its match's points; the rating row of the day is written when the table closes
  const match = await db.match.findFirstOrThrow({where: {round_id: ours.id}});
  const diff = (match.player_pair1_score - match.player_pair2_score) * (home ? 1 : -1);
  const rated = await db.playerRatingHistory.findUnique({where: {player_id_night: {player_id: player.id, night: new Date(`${day()}T00:00:00.000Z`)}}});
  expect(rated, "the closed table rated the day").not.toBeNull();

  const page = await as(me.phone!);
  await page.goto("/");
  // the tournament is still played, so Početna is status 3: the card on top, the Kolo's tables under it
  const card = page.getByRole("region", {name: "Kraj turnira"}).filter({has: page.getByRole("link", {name: `Kraj turnira: ${t.name}`})});
  await expect(card).toBeVisible();
  await expect(page.getByRole("region", {name: "Turnir"}).getByRole("tab", {selected: true})).toContainText("Kolo 1");
  await expect(card.getByRole("list", {name: "Vaši rezultati"}).getByRole("listitem")).toHaveText([/^1\s*Pobjede$/, /^0\s*Neriješeno$/, /^0\s*Porazi$/, new RegExp(`^${escape(formatChange(diff))}\\s*Razlika$`)]);
  await expect(card.getByRole("img", {name: `Promjena rejtinga ${formatChange(rated!.change)}`})).toBeVisible();
  await expect(card.getByRole("region", {name: "Kraj"}).getByRole("heading")).toHaveText("Odigrano jedino kolo");
  // a finished team can't leave, and the place's row gives way to the numbers
  await expect(page.getByRole("button", {name: /^Odlazimo/})).toHaveCount(0);
  await expect(card.getByRole("group", {name: "Lokacija"})).toHaveCount(0);
  await healthy(page);

  await card.getByRole("link", {name: "Poredak turnira"}).click();
  await expect(page).toHaveURL(new RegExp(`/turniri/${t.id}/poredak$`));
});

// The place's row never grows (option B of long names, the user 8.12., DECISIONS 137): a place's name too long for the
// row's one line is drawn a bit smaller, then ends in "…", never on two lines, so the row stays 64 px as with a short
// name. The test's own place, removed after it.
test("dugo ime lokacije na kartici turnira: jedan redak, malo manja slova pa …, a redak lokacije ostaje 64 px", async ({as, db, admin, tournaments, healthy}) => {
  const name = "Caffe bar Maksimir i ljetna terasa kod jezera Bundek (test)";
  const drop = async () => {
    await db.tournament.updateMany({where: {location: {name}}, data: {location_id: null}});
    await db.location.deleteMany({where: {name}});
  };
  await drop();
  const place = await db.location.create({data: {name, url: "https://maps.app.goo.gl/e2eDugoIme"}});
  try {
    const [team] = await teamsInNoLeague(db, 1);
    const t = await tournaments.make({name: "Kup na dugoj lokaciji", date: day(5), location_id: place.location_id});
    await addTeams(admin, t.id, [team]);

    const page = await as(team.phone!);
    await page.goto("/");
    const row = cardOf(page, "Sljedeći turnir", t.name).getByRole("group", {name: "Lokacija"});
    await expect(row).toContainText(name.slice(0, 20));
    await expect(row.getByRole("link", {name: "Otvori u kartama"})).toBeVisible();
    // the row's height, the title's font size and lines, and whether the title is cut with "…" (more than it shows)
    const drawn = await row.evaluate((group) => {
      const box = group.firstElementChild as HTMLElement;
      const title = box.querySelector("strong") as HTMLElement;
      const clip = title.closest("span[style]") as HTMLElement;
      return {
        height: Math.round(box.getBoundingClientRect().height),
        fontSize: parseFloat(getComputedStyle(title).fontSize),
        // one line: every box of it at the same top (a line cut with "…" lays out in more than one box)
        lines: new Set(Array.from(title.getClientRects()).map((r) => Math.round(r.top))).size,
        cut: clip.scrollWidth > clip.clientWidth + 1 && getComputedStyle(clip).textOverflow === "ellipsis",
      };
    });
    expect(drawn).toEqual({height: 64, fontSize: expect.any(Number), lines: 1, cut: true});
    expect(drawn.fontSize, "a bit smaller than the row's 15 px").toBeLessThan(15);
    await healthy(page);
  } finally {
    await drop();
  }
});


test("ime na karticama: mjesto za dva retka na svakoj, kratko ime u sredini, predugo malo manjim slovima pa …, pa su kartice jednako visoke", async ({as, db, admin, tournaments, healthy}) => {
  // one line (with a capital's accent), two lines, and more than two lines at the card's 28 px
  const names = ["Šokački kup", "Zimski kup na Bundeku", "Veliki božićni i novogodišnji kup svih kafića Maksimira, Peščenice, Trnja i Dubrave"];
  const [team] = await teamsInNoLeague(db, 1);
  const made: {id: number; name: string}[] = [];
  for (const [i, name] of names.entries()) {
    const t = await tournaments.make({name, date: day(5 + i)});
    await addTeams(admin, t.id, [team]);
    made.push(t);
  }

  const page = await as(team.phone!);
  await page.goto("/");
  const drawn = [];
  for (const t of made) {
    const card = cardOf(page, "Sljedeći turnir", t.name);
    await expect(card).toHaveCount(1);
    drawn.push(await nameOnCard(card, t.name));
  }
  const [short, two, long] = drawn;
  expect(short, names[0]).toMatchObject({slot: 57, lines: 1, fontSize: 28, middle: true, cut: false, accents: true});
  expect(two, names[1]).toMatchObject({slot: 57, lines: 2, fontSize: 28, middle: true, cut: false, accents: true});
  expect(long, names[2]).toMatchObject({slot: 57, lines: 2, middle: true, cut: true, accents: true});
  expect(long.fontSize, "a bit smaller than the card's 28 px").toBeLessThan(28);
  expect(new Set(drawn.map((d) => d.card)).size, `the cards' heights ${drawn.map((d) => d.card).join(", ")}`).toBe(1);
  await healthy(page);
});
