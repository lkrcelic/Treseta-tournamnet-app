// C1 · Skica kola on a night with Potvrda dolaska (DECISIONS 121): a team that Novo kolo paired and that takes Tu smo
// back before Objavi isn't seated. Objavi on the Skica already open is refused and publishes nothing; the Skica then
// names the team in red and holds Objavi, as a tournament holds a stale draft (DECISIONS 71); once the team says Tu smo
// again the Skica goes out. League "E2E · Novo kolo", whose night the fixture empties before and after; the night gets
// Okupljanje 00:00 and Početak 00:01 here, so at any hour of the league night it has started: the team's button is
// Odlazimo and Tu smo · Želimo uskočiti brings it back (Ipak otkazujemo before the start is the db test's,
// db/draftGone.test.ts).
import {escape} from "../../helpers/c3";
import {expect, pickTeams, test} from "../../helpers/c1";

test("ekipa iz odobrene Skice koja stisne Odlazimo: Objavi je odbijen, Skica je imenuje i ne da objaviti dok ekipa nije opet tu", async ({as, api, db, night, healthy}) => {
  // the league night now (until 08:00 the night before): the seed's tonight, unless 08:00 came since it was made or
  // comes while the test runs
  const parts = new Intl.DateTimeFormat("en-CA", {timeZone: "Europe/Zagreb", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23"}).formatToParts(new Date());
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  const minute = Number(part("hour")) * 60 + Number(part("minute"));
  const day = `${part("year")}-${part("month")}-${part("day")}`;
  const current = minute < 8 * 60 ? new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10) : day;
  test.skip(current !== night.night || (minute >= 8 * 60 - 2 && minute < 8 * 60), "08:00 starts another night, since the seed or while the test runs");
  const leagueId = night.league.id;
  const {home, away, phone} = await pickTeams(db, leagueId);
  const key = {league_id: leagueId, night: new Date(`${night.night}T00:00:00.000Z`)};
  const before = await db.leagueNight.findUniqueOrThrow({where: {league_id_night: key}});
  const tables = () => db.round.findMany({where: {leagueRounds: {some: {league_id: leagueId}}, round_date: key.night}});
  try {
    await db.leagueNight.update({where: {league_id_night: key}, data: {gathering_time: "00:00", start_time: "00:01"}});
    // both teams said Tu smo, Novo kolo paired them (Skica A, one table) and the admin approved it
    await db.leagueArrival.createMany({data: [home.id, away.id].map((team_id) => ({...key, team_id}))});
    const created = await night.admin.post("/api/rounds/generate-multiple", {
      data: {league_id: leagueId, present_teams: [home.id, away.id], numberOfRounds: 1, windowSize: 2, allowRepeats: true},
    });
    expect(created.status(), `Novo kolo: ${await created.text()}`).toBe(201);
    const approved = await night.admin.post(`/api/leagues/${leagueId}/nights/${night.night}/approve`);
    expect(approved.ok(), `Odobri sva: ${await approved.text()}`).toBeTruthy();

    const page = await as("admin");
    await page.goto(`/league/${leagueId}/manage?view=draft&date=${night.night}`);
    await expect(page.getByRole("heading", {name: "Skica kola"})).toBeVisible();
    const publish = page.getByRole("button", {name: "Objavi odobrena kola · 1/1"});
    const note = `Nakon što je skica složena, ${home.name} više nije tu. Uredi stolove ili odbaci skicu pa složi kolo ponovo.`;
    const gone = page.getByRole("alert").filter({hasText: new RegExp(`^${escape(note)}$`)});
    await expect(publish).toBeEnabled();
    await expect(gone).toHaveCount(0);

    // meanwhile the team presses Odlazimo on its phone
    const player = await api(phone);
    const left = await player.post(`/api/leagues/${leagueId}/arrival`, {data: {team_id: home.id, action: "leave"}});
    expect(left.ok(), `Odlazimo: ${await left.text()}`).toBeTruthy();

    // Objavi on the Skica open from before: refused, nothing out; the Skica names the team and holds Objavi
    await publish.click();
    await expect(page.getByRole("alert").filter({hasText: `Skica se ne može objaviti. ${note}`})).toBeVisible();
    await expect(gone).toBeVisible();
    await expect(publish).toBeDisabled();
    expect((await tables()).map((t) => t.status)).toEqual(["APPROVED"]);
    // and so it is when the Skica is opened again
    await page.reload();
    await expect(gone).toBeVisible();
    await expect(publish).toBeDisabled();

    // Tu smo · Želimo uskočiti: the team is here again, and the Skica goes out as it was
    const back = await player.post(`/api/leagues/${leagueId}/arrival`, {data: {team_id: home.id, action: "confirm"}});
    expect(back.ok(), `Tu smo · Želimo uskočiti: ${await back.text()}`).toBeTruthy();
    await page.reload();
    await expect(publish).toBeEnabled();
    await expect(gone).toHaveCount(0);
    await publish.click();
    await expect(page.getByText("Sva kola su objavljena")).toBeVisible();
    expect((await tables()).map((t) => [t.status, [t.team1_id, t.team2_id].sort()])).toEqual([["PUBLISHED", [home.id, away.id].sort()]]);
    await healthy(page);
  } finally {
    await db.leagueArrival.deleteMany({where: key});
    await db.leagueNight.update({where: {league_id_night: key}, data: {gathering_time: before.gathering_time, start_time: before.start_time}});
  }
});
