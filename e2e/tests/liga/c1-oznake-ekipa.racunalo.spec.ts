// C1 · Zabrana and Neaktivna beside a team's name on the admin's lists (Bela's DECISIONS 145), on the computer: Ekipe
// lige and Novo kolo on a night with Potvrda dolaska (Neaktivna, then whether the team came), and a tournament's
// Prijave (the teams in, and its Lista čekanja filter; Zabrana). Treseta's league has no bans (BELA_SYNC.md · Tu smo without the bans),
// so a team's sign-up ban shows only on the tournament's lists, never on the league's. The
// league, its night, the tournament, the teams and the bans are the test's own, made in the database and removed after.
import {expect, test} from "../../helpers/fixtures";

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const iso = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
// "Zabrana · 21. 12." as playBanChip writes the last day
const chip = (date: string) => `Zabrana · ${Number(date.slice(8, 10))}. ${Number(date.slice(5, 7))}.`;

// the league night now (until 08:00 it is the night before), and whether 08:00 is about to start another one
function leagueNightNow() {
  const parts = new Intl.DateTimeFormat("en-CA", {timeZone: "Europe/Zagreb", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23"}).formatToParts(new Date());
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  const minute = Number(part("hour")) * 60 + Number(part("minute"));
  const day = `${part("year")}-${part("month")}-${part("day")}`;
  const night = minute < 8 * 60 ? new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10) : day;
  return {night, nearEight: minute >= 8 * 60 - 2 && minute < 8 * 60};
}

test("Neaktivna stands beside a team's name in Ekipe lige and Novo kolo, and Zabrana in the tournament's sign-ups only", async ({as, db, healthy}) => {
  const now = leagueNightNow();
  test.skip(now.nearEight, "08:00 starts another night while the test runs");
  const tag = `${Date.now()}`;
  const until = iso(10);
  const names = {banned: `E2E OZ ${tag} Zabrana`, both: `E2E OZ ${tag} Obje`, inactive: `E2E OZ ${tag} Neaktivna`, plain: `E2E OZ ${tag} Obična`};
  const league = await db.league.create({data: {league_name: `E2E · Oznake ${tag}`, rounds_per_night: 2}});
  const teams = Object.fromEntries(await Promise.all(Object.entries(names).map(async ([k, n]) => [k, await db.team.create({data: {team_name: n}})] as const)));
  const ids = Object.values(teams).map((t) => t.team_id);
  // two places and three teams: the banned one that signed up last waits
  const tournament = await db.tournament.create({data: {tournament_name: `E2E · Oznake ${tag}`, date: new Date(`${iso(20)}T00:00:00.000Z`), max_teams: 2}});
  try {
    await db.leagueTeam.createMany({
      data: Object.entries(teams).map(([k, t]) => ({league_id: league.league_id, team_id: t.team_id, active: k !== "inactive" && k !== "both"})),
    });
    await db.signupBan.createMany({
      data: [teams.banned, teams.both].map((t) => ({team_id: t.team_id, until: new Date(`${until}T00:00:00.000Z`), reason: "E2E oznake"})),
    });
    // tonight with Potvrda dolaska, started at 00:01 so it is on at any hour: the banned and the inactive team said Tu smo
    const night = new Date(`${now.night}T00:00:00.000Z`);
    await db.leagueNight.create({data: {league_id: league.league_id, night, gathering_time: "00:00", start_time: "00:01"}});
    await db.leagueArrival.createMany({data: [teams.banned, teams.inactive].map((t) => ({league_id: league.league_id, night, team_id: t.team_id}))});
    await db.tournamentTeam.createMany({
      data: [
        {tournament_id: tournament.tournament_id, team_id: teams.banned.team_id, registered_at: new Date(Date.now() - 3 * 60_000)},
        {tournament_id: tournament.tournament_id, team_id: teams.plain.team_id, registered_at: new Date(Date.now() - 2 * 60_000)},
        {tournament_id: tournament.tournament_id, team_id: teams.both.team_id, registered_at: new Date(Date.now() - 60_000), status: "WAITING"},
      ],
    });

    const page = await as("admin");

    // Ekipe lige: no league bans, so no Zabrana chip ("Zabrana · …"; one team's name has the word) beside any name (Neaktivna is the row's Status here)
    await page.goto(`/league/${league.league_id}/manage?view=teams`);
    const list = page.getByRole("region", {name: `Ekipe lige ${league.league_name}`});
    const row = (name: string) => list.getByRole("listitem").filter({hasText: new RegExp(`^${escape(name)}`)});
    for (const name of Object.values(names)) {
      await expect(row(name)).toBeVisible();
      await expect(row(name)).not.toContainText("Zabrana ·");
    }

    // Novo kolo's table: Neaktivna beside the name, then Dolazak and its button (Bela's DECISIONS 146). A team with a
    // sign-up ban is like any other here (no league bans): the two that came play, the inactive one too.
    await page.goto(`/league/${league.league_id}/manage?view=create`);
    const present = page.getByRole("region", {name: "Ekipe večeras"});
    const team = (name: string) => present.getByRole("listitem", {name, exact: true});
    // (the teams have no players, so "Bez igrača" follows the tag)
    await expect(team(names.inactive)).toContainText(/Neaktivna\s*Bez igrača\s*Tu · \d{1,2}:\d{2}\s*Otišli$/);
    await expect(team(names.both)).toContainText(/Neaktivna\s*Bez igrača\s*Nije potvrdila\s*Potvrdi dolazak$/);
    await expect(team(names.banned)).toContainText(/Tu · \d{1,2}:\d{2}\s*Otišli$/);
    await expect(team(names.plain)).toContainText(/Nije potvrdila\s*Potvrdi dolazak$/);
    for (const name of Object.values(names)) await expect(team(name)).not.toContainText("Zabrana ·");
    await expect(team(names.plain)).not.toContainText("Neaktivna");
    await expect(page.getByRole("region", {name: "Večeras", exact: true})).toContainText(/^2\s*Tu\s*2\s*Nije potvrdilo\s*4\s*Ekipe u ligi\s*2\s*Neaktivne ekipe/);
    await expect(page.getByRole("button", {name: /^Kreiraj kolo · 2 ekipe/})).toBeVisible();

    // the tournament: the ban beside the name in Prijave, the teams in and on Lista čekanja (DECISIONS 148)
    await page.goto(`/turniri/${tournament.tournament_id}/upravljanje?view=prijave`);
    const entries = page.getByRole("list", {name: "Ekipe turnira"});
    const entry = (name: string) => entries.getByRole("listitem").filter({hasText: new RegExp(`^${escape(name)}`)});
    await expect(entry(names.banned)).toContainText(chip(until));
    await expect(entry(names.plain)).toBeVisible();
    await expect(entry(names.plain)).not.toContainText("Zabrana");
    // the old address of Lista čekanja opens Prijave on its filter
    await page.goto(`/turniri/${tournament.tournament_id}/upravljanje?view=cekanje`);
    await expect(page.getByRole("radio", {name: /^Lista čekanja/})).toBeChecked();
    await expect(entry(names.both)).toContainText(chip(until));
    await expect(entry(names.both)).toContainText("Lista čekanja 1.");
    await expect(entry(names.plain)).toHaveCount(0);
    await healthy(page);
  } finally {
    await db.signupBan.deleteMany({where: {team_id: {in: ids}}});
    await db.tournament.deleteMany({where: {tournament_id: tournament.tournament_id}});
    await db.league.deleteMany({where: {league_id: league.league_id}});
    await db.team.deleteMany({where: {team_id: {in: ids}}});
  }
});
