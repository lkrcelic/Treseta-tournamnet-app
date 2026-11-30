// Početna and a league night (REDESIGN_PLAN.md package 2, DECISIONS 109–110): while the player's league plays tonight,
// Početna reads the evening and the player's table again every 30 s, so the Kolo the admin publishes meanwhile turns
// it to status 3 with the team's table on top (Započni igru) and the night's Poredak i kola under it, without a reload.
// The league is C1's E2E · Novo kolo, whose night the fixture empties before and after (helpers/c1.ts).
import {escape} from "../../helpers/c3";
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
// Sljedeći stol with the table just played (its number, which of the night's Kola, the table's wins) and both teams;
// C1's night has no start time, so no Odlazimo. The night plays two Kolos (Broj kola 2, put back after).
test("liga na Početnoj između kola: nakon odigranog stola kartica Sljedeći stol sa stolom, kolom i pobjedama za stolom, bez Odlazimo kad večer nema početak", async ({as, db, night, healthy}) => {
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
    // which of tonight's Kola so far (the first of one published), and team 1 won both matches: the team's side first
    await expect(next).toContainText(`Kolo 1/1 · ${table.team1.id === home.id ? "2 : 0" : "0 : 2"}`);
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
