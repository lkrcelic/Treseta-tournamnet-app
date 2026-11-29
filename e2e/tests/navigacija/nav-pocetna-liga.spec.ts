// Početna and a league night (REDESIGN_PLAN.md package 2, DECISIONS 109–110): while the player's league plays tonight,
// Početna reads the evening and the player's table again every 30 s, so the Kolo the admin publishes meanwhile turns
// it to status 3 with the team's table on top (Započni igru) and the night's Poredak i kola under it, without a reload.
// The league is C1's E2E · Novo kolo, whose night the fixture empties before and after (helpers/c1.ts).
import {escape} from "../../helpers/c3";
import {expect, pickTeams, test} from "../../helpers/c1";
import {publishTable} from "../../helpers/scorepad";

test("kolo objavljeno dok je Početna otvorena pokaže stol ekipe na sljedećem čitanju od 30 s, s Poredak i kola ispod", async ({as, db, night, healthy}) => {
  const {home, away, phone} = await pickTeams(db, night.league.id);
  const page = await as(phone);
  await page.clock.install();
  await page.goto("/");
  const start = page.getByRole("button", {name: new RegExp(`^STOL \\d+ .*${escape(home.name)}.*Započni igru$`)});
  // status 2 first, read without a table: tonight's card of the night that has no Kolo yet
  await expect(page.getByRole("region", {name: "Večeras"})).toBeVisible();
  await expect(start).toHaveCount(0);

  const table = await publishTable(night.admin, db, night.league.id, night.night, [home.id, away.id]);
  await page.clock.fastForward(30_000);
  await expect(start).toBeVisible();
  const pills = page.getByRole("region", {name: "Liga"}).getByRole("tablist", {name: "Poredak i kola"});
  await expect(pills.getByRole("tab", {selected: true})).toHaveText(`Kolo ${table.roundNumber}`);
  await healthy(page);
});

// The same night with Potvrda dolaska (01 A, Liga 5, 5b, 8, 8b, Turnir 9c): the test gives tonight's night of E2E ·
// Novo kolo its own Okupljanje 00:00 and Početak 23:59 (the window is open all evening), and puts it back after.
// Potvrđujemo dolazak stays pressed until the card turns into Krećemo uskoro; Odlazimo before the start asks first and
// takes the confirmation back; once the start time is past (moved to 00:00) the team sees Niste potvrdili dolazak, and
// Tu smo · Želimo uskočiti turns cream while it sends and brings Krećemo uskoro (no Kolo yet tonight).
test("Potvrda dolaska lige na Početnoj: Potvrđujemo dolazak → Krećemo uskoro, Odlazimo prije početka vraća potvrdu, a nakon početka Tu smo · Želimo uskočiti", async ({as, db, night, healthy}) => {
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

    const confirm = box.getByRole("button", {name: "Potvrđujemo dolazak"});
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
