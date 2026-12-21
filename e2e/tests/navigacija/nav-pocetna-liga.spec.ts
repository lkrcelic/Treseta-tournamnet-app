// Početna and a league night (REDESIGN_PLAN.md package 2, DECISIONS 109–110): while the player's league plays tonight,
// Početna reads the evening and the player's table again every 30 s, so the Kolo the admin publishes meanwhile turns
// it to status 3 with the team's table on top (Započni igru) and the night's Poredak i kola under it, without a reload.
// The league is C1's E2E · Novo kolo, whose night the fixture empties before and after (helpers/c1.ts).
import {nightLabel} from "@/app/_lib/nights";
import {formatChange} from "@/app/_lib/ui/ratings";
import {addTeams, day, escape, makeTournament, removeTournament, type Entry} from "../../helpers/c3";
import {nameOnCard} from "../../helpers/cardName";
import {expect, pickTeams, test} from "../../helpers/c1";
import {publishTable, removeNight} from "../../helpers/scorepad";
import {playLeagueTable, setNightRounds} from "../../helpers/leagueTable";

test("kolo objavljeno dok je Početna otvorena pokaže stol ekipe na sljedećem čitanju od 30 s, s Poredak i kola ispod", async ({as, db, night, healthy}) => {
  const {home, away, phone} = await pickTeams(db, night.league.id);
  const page = await as(phone);
  await page.clock.install();
  await page.goto("/");
  const start = page.getByRole("button", {name: new RegExp(`^STOL \\d+ .*${escape(home.name)}.*Započni igru$`)});
  // status 2 first, read without a table: tonight's card of the night that has no Kolo yet, and no dot on Natjecanja
  const natjecanja = page.getByRole("navigation", {name: "Glavna"}).getByRole("link", {name: /^Natjecanja/});
  await expect(page.getByRole("region", {name: "Večeras"})).toBeVisible();
  await expect(start).toHaveCount(0);
  await expect(natjecanja).toHaveAccessibleName("Natjecanja");

  await publishTable(night.admin, db, night.league.id, night.night, [home.id, away.id]);
  await page.clock.fastForward(30_000);
  await expect(start).toBeVisible();
  // the pill is the night's first Kolo (Kolo 1), whatever the season's round number (DECISIONS 110)
  const pills = page.getByRole("region", {name: "Liga"}).getByRole("tablist", {name: "Poredak i kola"});
  await expect(pills.getByRole("tab", {selected: true})).toHaveText("Kolo 1");
  // status 3: the red dot on Natjecanja while the player's league is played
  await expect(natjecanja).toHaveAccessibleName("Natjecanja, igraš uživo");
  await healthy(page);
});

// The same night with Potvrda dolaska (01 A, Liga 5, 5b, 8, 8b, Turnir 9c): the test gives tonight's night of E2E ·
// Novo kolo its own Okupljanje 00:00 and Početak 23:59 (the window is open all evening), and puts it back after.
// Tu smo stays pressed until the card turns into Krećemo uskoro; Odlazimo before the start asks first and
// takes the confirmation back; once the start time is past (moved to 00:00) the team sees Niste potvrdili dolazak, and
// Tu smo · Želimo uskočiti turns cream while it sends and brings Krećemo uskoro (no Kolo yet tonight).
test("Potvrda dolaska lige na Početnoj: Tu smo → Krećemo uskoro, Odlazimo prije početka vraća potvrdu, a nakon početka Tu smo · Želimo uskočiti", async ({as, db, night, healthy}) => {
  const zagreb = new Intl.DateTimeFormat("en-GB", {timeZone: "Europe/Zagreb", hour: "2-digit", minute: "2-digit", hourCycle: "h23"}).format(new Date());
  test.skip(zagreb >= "23:50" || zagreb < "08:00", "the night's window (00:00–23:59 of the league night) is open only between 08:00 and 23:50");
  const {home, phone} = await pickTeams(db, night.league.id);
  const key = {league_id: night.league.id, night: new Date(`${night.night}T00:00:00.000Z`)};
  const before = await db.leagueNight.findUniqueOrThrow({where: {league_id_night: key}});
  const arrival = () => db.leagueArrival.findUnique({where: {league_id_night_team_id: {...key, team_id: home.id}}});
  try {
    await db.leagueNight.update({where: {league_id_night: key}, data: {gathering_time: "00:00", start_time: "23:59"}});
    const page = await as(phone);
    await page.goto("/");
    const card = page.getByRole("region", {name: "Tvoja natjecanja"}).getByRole("region", {name: "Večeras"}).filter({hasText: night.league.name});
    const box = card.getByRole("region", {name: "Potvrda dolaska"});
    await expect(box.getByRole("heading", {name: "Potvrdite dolazak do 23:59"})).toBeVisible();
    await healthy(page);

    const confirm = box.getByRole("button", {name: "Tu smo", exact: true});
    await confirm.click();
    await expect(confirm).toHaveAttribute("aria-busy", "true");
    const soon = page.getByRole("region", {name: "Tvoja natjecanja"}).getByRole("region", {name: "Krećemo uskoro"});
    await expect(soon).toBeVisible({timeout: 10_000});
    await expect(soon).toContainText("Dolazak potvrđen");
    expect((await arrival())?.left_at, "Tu smo is saved").toBeNull();

    // Odlazimo before the start: asked first, then the confirmation is gone and the card asks again
    await page.getByRole("button", {name: "Odlazimo", exact: true}).click();
    const sheet = page.getByRole("dialog", {name: "Odlazite?"});
    await sheet.getByRole("button", {name: "Odlazimo"}).click();
    await expect(sheet).toHaveCount(0);
    await expect(box.getByRole("heading", {name: "Potvrdite dolazak do 23:59"})).toBeVisible();
    expect(await arrival(), "before the start leaving withdraws the confirmation").toBeNull();

    // the start time has passed: the team didn't come, and can still jump in
    await db.leagueNight.update({where: {league_id_night: key}, data: {gathering_time: null, start_time: "00:00"}});
    await page.reload();
    await expect(box.getByRole("heading", {name: "Niste potvrdili dolazak"})).toBeVisible();
    const join = box.getByRole("button", {name: "Tu smo · Želimo uskočiti"});
    await join.click();
    await expect(join).toHaveAttribute("aria-pressed", "true");
    await expect(soon).toBeVisible({timeout: 10_000});
    expect((await arrival())?.left_at, "the team is here again").toBeNull();
    await healthy(page);
  } finally {
    await db.leagueArrival.deleteMany({where: {league_id: key.league_id, night: key.night}});
    await db.leagueNight.update({where: {league_id_night: key}, data: {gathering_time: before.gathering_time, start_time: before.start_time}});
  }
});

// Between the league's Kolos (01 A, Liga 14–15b, DECISIONS 117): once the team's table is played, Početna's card is
// Sljedeći stol with the table just played (its number, which of the night's Kola) and both teams, without its score
// (canvas Plave kartice, DECISIONS 136); C1's night has no start time, so no Odlazimo. The night plays two Kolos (Broj
// kola 2, put back after).
test("liga na Početnoj između kola: nakon odigranog stola kartica Sljedeći stol sa stolom i kolom, bez rezultata i bez Odlazimo kad večer nema početak", async ({as, db, night, healthy}) => {
  const {home, away, phone} = await pickTeams(db, night.league.id);
  const rounds = await setNightRounds(night.admin, night.league.id, night.night, 2);
  try {
    const table = await publishTable(night.admin, db, night.league.id, night.night, [home.id, away.id]);
    const number = (await db.round.findUniqueOrThrow({where: {id: table.roundId}})).table_number;
    await playLeagueTable(night.admin, db, table.roundId);
    const page = await as(phone);
    await page.goto("/");
    const next = page.getByRole("region", {name: "Sljedeći stol"});
    await expect(next).toContainText(`STOL ${number}`);
    // which of tonight's Kola so far (the first of one published), and no score of the table
    await expect(next).toContainText("Kolo 1/1");
    await expect(next).not.toContainText(/\d : \d/);
    await expect(next).toContainText(home.name);
    await expect(next).toContainText(away.name);
    await expect(page.getByRole("button", {name: "Odlazimo", exact: true})).toHaveCount(0);
    await healthy(page);
  } finally {
    await removeNight(night.admin, night.league.id, night.night);
    await rounds.restore();
  }
});

// Odlazimo after the start (01 A, Liga 8, 9; DECISIONS 111, 117): the night's start is 00:00, so it has passed whenever
// the test runs. Between Kolos Odlazimo asks first ("Ekipa ne ulazi u iduća kola večeras."), then the team has left
// (Otišli ste); Tu smo · Želimo uskočiti brings it back before the next Kolo: Sljedeći stol again, with Odlazimo.
test("liga na Početnoj nakon početka: Odlazimo između kola pita prije, ekipa je Otišli ste, a Tu smo · Želimo uskočiti je vraća za sljedeće kolo", async ({as, db, night, healthy}) => {
  const {home, away, phone} = await pickTeams(db, night.league.id);
  const key = {league_id: night.league.id, night: new Date(`${night.night}T00:00:00.000Z`)};
  const before = await db.leagueNight.findUniqueOrThrow({where: {league_id_night: key}});
  const arrival = () => db.leagueArrival.findUnique({where: {league_id_night_team_id: {...key, team_id: home.id}}});
  const rounds = await setNightRounds(night.admin, night.league.id, night.night, 2);
  try {
    await db.leagueNight.update({where: {league_id_night: key}, data: {gathering_time: null, start_time: "00:00"}});
    // both teams said Tu smo before they sat down, as every team at a table of a night with a start time has (Objavi
    // refuses a Skica with a team that isn't here: DECISIONS 121)
    await db.leagueArrival.createMany({data: [home.id, away.id].map((team_id) => ({...key, team_id}))});
    const table = await publishTable(night.admin, db, night.league.id, night.night, [home.id, away.id]);
    await playLeagueTable(night.admin, db, table.roundId);
    const page = await as(phone);
    await page.goto("/");
    await expect(page.getByRole("region", {name: "Sljedeći stol"})).toBeVisible();

    await page.getByRole("button", {name: "Odlazimo", exact: true}).click();
    const sheet = page.getByRole("dialog", {name: "Odlazite?"});
    await expect(sheet).toContainText("Ekipa ne ulazi u iduća kola večeras.");
    await sheet.getByRole("button", {name: "Odlazimo"}).click();
    await expect(sheet).toHaveCount(0);
    const box = page.getByRole("region", {name: "Potvrda dolaska"});
    await expect(box.getByRole("heading", {name: "Otišli ste"})).toBeVisible();
    await expect.poll(async () => (await arrival())?.left_at ?? null, {message: "the team has left"}).not.toBeNull();

    await box.getByRole("button", {name: "Tu smo · Želimo uskočiti"}).click();
    const back = page.getByRole("region", {name: "Sljedeći stol"});
    await expect(back).toContainText("Kolo 1/1", {timeout: 10_000});
    await expect(page.getByRole("button", {name: "Odlazimo", exact: true})).toBeVisible();
    await expect(box).toHaveCount(0);
    expect((await arrival())?.left_at, "the team is here again").toBeNull();
    await healthy(page);
  } finally {
    await removeNight(night.admin, night.league.id, night.night);
    await db.leagueArrival.deleteMany({where: {league_id: key.league_id, night: key.night}});
    await db.leagueNight.update({where: {league_id_night: key}, data: {gathering_time: before.gathering_time, start_time: before.start_time}});
    await rounds.restore();
  }
});

// A Kolo published before the start time (DECISIONS 119.8: "ako je krenulo, krenulo je"): the night starts at 23:59,
// but the team's Kolo is out and played, so Odlazimo between Kolos is a leave (Otišli ste, left_at kept), not a
// withdrawal of Tu smo. The night's window (00:00–23:59) is open only between 08:00 and 23:50.
test("liga na Početnoj prije početka, a kolo je već izašlo: Odlazimo između kola je odlazak (Otišli ste), ne poništavanje potvrde", async ({as, db, night, healthy}) => {
  const zagreb = new Intl.DateTimeFormat("en-GB", {timeZone: "Europe/Zagreb", hour: "2-digit", minute: "2-digit", hourCycle: "h23"}).format(new Date());
  test.skip(zagreb >= "23:50" || zagreb < "08:00", "the night's window (00:00–23:59 of the league night) is open only between 08:00 and 23:50");
  const {home, away, phone} = await pickTeams(db, night.league.id);
  const key = {league_id: night.league.id, night: new Date(`${night.night}T00:00:00.000Z`)};
  const before = await db.leagueNight.findUniqueOrThrow({where: {league_id_night: key}});
  const arrival = () => db.leagueArrival.findUnique({where: {league_id_night_team_id: {...key, team_id: home.id}}});
  const rounds = await setNightRounds(night.admin, night.league.id, night.night, 2);
  try {
    await db.leagueNight.update({where: {league_id_night: key}, data: {gathering_time: "00:00", start_time: "23:59"}});
    // both teams said Tu smo before they sat down (Objavi refuses a Skica with a team that isn't here: DECISIONS 121)
    await db.leagueArrival.createMany({data: [home.id, away.id].map((team_id) => ({...key, team_id}))});
    const table = await publishTable(night.admin, db, night.league.id, night.night, [home.id, away.id]);
    await playLeagueTable(night.admin, db, table.roundId);
    const page = await as(phone);
    await page.goto("/");
    await expect(page.getByRole("region", {name: "Sljedeći stol"})).toBeVisible();
    await page.getByRole("button", {name: "Odlazimo", exact: true}).click();
    const sheet = page.getByRole("dialog", {name: "Odlazite?"});
    // the between-tables words, not "Potvrda dolaska se poništava"
    await expect(sheet).toContainText("Ekipa ne ulazi u iduća kola večeras.");
    await sheet.getByRole("button", {name: "Odlazimo"}).click();
    await expect(page.getByRole("region", {name: "Potvrda dolaska"}).getByRole("heading", {name: "Otišli ste"})).toBeVisible();
    await expect.poll(async () => (await arrival())?.left_at ?? null, {message: "the team has left, its Tu smo kept"}).not.toBeNull();
    await healthy(page);
  } finally {
    await removeNight(night.admin, night.league.id, night.night);
    await db.leagueArrival.deleteMany({where: {league_id: key.league_id, night: key.night}});
    await db.leagueNight.update({where: {league_id_night: key}, data: {gathering_time: before.gathering_time, start_time: before.start_time}});
    await rounds.restore();
  }
});

// Kraj večeri (canvas Plave kartice K02, DECISIONS 136): once the team's table of the night's last Kolo is played, the
// card says so with the team's numbers of the night (Pobjede, Neriješeno, Porazi, Razlika), the player's rating change
// over it, and the night's Dnevni poredak. The night plays one Kolo (Broj kola 1, put back after); team 1 wins both
// matches.
test("liga na Početnoj nakon zadnjeg kola: Kraj večeri s brojkama ekipe, promjenom rejtinga i Dnevnim poretkom", async ({as, db, night, healthy}) => {
  const {home, away, phone} = await pickTeams(db, night.league.id);
  const rounds = await setNightRounds(night.admin, night.league.id, night.night, 1);
  try {
    const table = await publishTable(night.admin, db, night.league.id, night.night, [home.id, away.id]);
    await playLeagueTable(night.admin, db, table.roundId);
    const first = table.team1.id === home.id;
    // the home team's difference is its two matches' points; the rating row of the night is written when the table closes
    const matches = await db.match.findMany({where: {round_id: table.roundId}});
    const diff = matches.reduce((s, m) => s + m.player_pair1_score - m.player_pair2_score, 0) * (first ? 1 : -1);
    const player = home.players.find((p) => p.username === phone)!;
    const rated = await db.playerRatingHistory.findUnique({where: {player_id_night: {player_id: player.id, night: new Date(`${night.night}T00:00:00.000Z`)}}});
    expect(rated, "the closed table rated the night").not.toBeNull();

    const page = await as(phone);
    await page.goto("/");
    const end = page.getByRole("region", {name: "Kraj večeri"});
    await expect(end).toContainText(night.league.name);
    await expect(end).toContainText(home.name);
    await expect(end.getByRole("list", {name: "Vaši rezultati"}).getByRole("listitem")).toHaveText([
      new RegExp(`^${first ? 1 : 0}\\s*Pobjede$`),
      /^0\s*Neriješeno$/,
      new RegExp(`^${first ? 0 : 1}\\s*Porazi$`),
      new RegExp(`^${escape(formatChange(diff))}\\s*Razlika$`),
    ]);
    await expect(end.getByRole("img", {name: `Promjena rejtinga ${formatChange(rated!.change)}`})).toBeVisible();
    await expect(end.getByRole("region", {name: "Kraj"}).getByRole("heading")).toHaveText("Odigrano jedino kolo");
    // tonight's card has no date, and the numbers take the place's row
    await expect(end.getByRole("link", {name: /^Raspored, /})).toHaveCount(0);
    await expect(end.getByRole("group", {name: "Lokacija"})).toHaveCount(0);
    await healthy(page);

    await end.getByRole("link", {name: "Dnevni poredak"}).click();
    await expect(page).toHaveURL(new RegExp(`/league/${night.league.id}/daily-standings\\?date=${night.night}$`));
  } finally {
    await removeNight(night.admin, night.league.id, night.night);
    await rounds.restore();
  }
});

// Before the day the league's card is Sljedeća večer, the only league card with a date (canvas Plave kartice, DECISIONS
// 136), and the date opens that league's Raspored (answer 29). C1's league has only tonight's night, so the test moves
// it to next week (its teams move with it) and back.
test("liga na Početnoj prije svoje večeri: kartica Sljedeća večer s datumom koji otvara Raspored lige i imenom ekipe koje otvara ekipu", async ({as, db, night, healthy}) => {
  const {home, phone} = await pickTeams(db, night.league.id);
  const tonight = new Date(`${night.night}T00:00:00.000Z`);
  const nextWeek = new Date(tonight.getTime() + 7 * 86_400_000);
  const key = (d: Date) => ({league_id_night: {league_id: night.league.id, night: d}});
  await db.leagueNight.update({where: key(tonight), data: {night: nextWeek}});
  try {
    const page = await as(phone);
    await page.goto("/");
    const card = page.getByRole("region", {name: "Tvoja natjecanja"}).getByRole("region", {name: "Sljedeća večer"}).filter({hasText: night.league.name});
    await expect(card).toContainText(home.name);
    // the team's name opens the team's page
    await expect(card.getByRole("link", {name: home.name, exact: true})).toHaveAttribute("href", `/teams/${home.id}`);
    const date = card.getByRole("link", {name: /^Raspored, /});
    await expect(date).toContainText(nightLabel(nextWeek.toISOString().slice(0, 10)));
    await healthy(page);

    await date.click();
    await expect(page).toHaveURL(new RegExp(`/raspored\\?league=${night.league.id}$`));
  } finally {
    await db.leagueNight.update({where: key(nextWeek), data: {night: tonight}});
  }
});

// The user's case (8.12., DECISIONS 143): Sljedeća večer with the league's name on one line next to Sljedeći turnir with
// a name on two lines. The league's name is no link, so it sits right in its place (a tournament's is in its link). As
// in the test above, C1's night moves to next week and back; the tournament has the night's place, so both cards have
// the same rows.
test("ime lige na kartici Sljedeća večer: u sredini mjesta za dva retka, pa je kartica lige visoka kao kartica turnira s imenom u dva retka", async ({as, db, night, healthy}) => {
  const {home, phone} = await pickTeams(db, night.league.id);
  const tonight = new Date(`${night.night}T00:00:00.000Z`);
  const nextWeek = new Date(tonight.getTime() + 7 * 86_400_000);
  const key = (d: Date) => ({league_id_night: {league_id: night.league.id, night: d}});
  const row = await db.leagueNight.findUniqueOrThrow({where: key(tonight), select: {location_id: true, league: {select: {location_id: true}}}});
  const t = await makeTournament(night.admin, {name: "Zimski kup na Bundeku", date: day(2), location_id: row.location_id ?? row.league.location_id});
  try {
    await db.leagueNight.update({where: key(tonight), data: {night: nextWeek}});
    await addTeams(night.admin, t.id, [{id: home.id, name: home.name} as Entry]);
    const page = await as(phone);
    await page.goto("/");
    const cards = page.getByRole("region", {name: "Tvoja natjecanja"});
    const league = cards.getByRole("region", {name: "Sljedeća večer"}).filter({hasText: night.league.name});
    const tournament = cards.getByRole("region", {name: "Sljedeći turnir"}).filter({hasText: t.name});
    await expect(league).toContainText(home.name);
    await expect(tournament).toContainText(home.name);
    const [mine, theirs] = [await nameOnCard(league, night.league.name), await nameOnCard(tournament, t.name)];
    expect(mine, night.league.name).toMatchObject({slot: 57, lines: 1, fontSize: 28, middle: true, cut: false, accents: true});
    expect(theirs, t.name).toMatchObject({slot: 57, lines: 2, fontSize: 28, middle: true, cut: false});
    expect(mine.card, "the league's card as tall as the tournament's").toBe(theirs.card);
    await healthy(page);
  } finally {
    await db.leagueNight.updateMany({where: {league_id: night.league.id, night: nextWeek}, data: {night: tonight}});
    await removeTournament(db, night.admin, t.id);
  }
});

