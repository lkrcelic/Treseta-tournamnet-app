// C1 · Novo kolo on the phone (Bela's DECISIONS 145, 149) in Treseta, whose league has no bans (BELA_SYNC.md · Tu smo
// without the bans): a team with a sign-up ban (the tournaments') that came plays like any other, with no Zabrana; the
// inactive team that came plays, with Neaktivna beside its name; the team that didn't come is under Ne igra with its
// Dolazak. The league, its night, the teams and the ban are the test's own, made in the database and removed after.
import {expect, test} from "../../helpers/fixtures";
import {leagueNightNow} from "../../helpers/ekipeVeceri";

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const iso = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

test("on the phone a team with a sign-up ban plays Novo kolo like any other, the inactive team that came plays, and the one that didn't is under Ne igra", async ({as, db, healthy}) => {
  const now = leagueNightNow();
  test.skip(now.nearEight, "08:00 starts another night while the test runs");
  const tag = `${Date.now()}`;
  const until = iso(10);
  const names = {banned: `E2E OZM ${tag} Zabrana`, inactive: `E2E OZM ${tag} Neaktivna`, plain: `E2E OZM ${tag} Obična`};
  const league = await db.league.create({data: {league_name: `E2E · Oznake mobitel ${tag}`, rounds_per_night: 2}});
  const teams = Object.fromEntries(await Promise.all(Object.entries(names).map(async ([k, n]) => [k, await db.team.create({data: {team_name: n}})] as const)));
  const ids = Object.values(teams).map((t) => t.team_id);
  try {
    await db.leagueTeam.createMany({data: Object.entries(teams).map(([k, t]) => ({league_id: league.league_id, team_id: t.team_id, active: k !== "inactive"}))});
    await db.signupBan.create({data: {team_id: teams.banned.team_id, until: new Date(`${until}T00:00:00.000Z`), reason: "E2E oznake mobitel"}});
    // tonight with Potvrda dolaska, started at 00:01 so it is on at any hour: the banned and the inactive team said Tu smo
    const night = new Date(`${now.night}T00:00:00.000Z`);
    await db.leagueNight.create({data: {league_id: league.league_id, night, gathering_time: "00:00", start_time: "00:01"}});
    await db.leagueArrival.createMany({data: [teams.banned, teams.inactive].map((t) => ({league_id: league.league_id, night, team_id: t.team_id}))});

    const page = await as("admin");
    await page.goto(`/league/${league.league_id}/manage?view=create`);
    await expect(page.getByRole("heading", {name: "Novo kolo"})).toBeVisible();
    // the two teams that came play, the one with a sign-up ban too
    const who = page.getByRole("region", {name: "Tko igra večeras"});
    await expect(who.getByRole("status")).toHaveText(/^2 \/ 3\s*ekipe igraju večeras$/);
    // Ne igra: only the team that didn't come, with its Dolazak and Potvrdi dolazak right there (Bela's DECISIONS 152);
    // the test's teams have no players, so it says Bez igrača
    const outList = who.getByRole("list", {name: "Ekipe koje ne igraju"});
    const out = outList.getByRole("listitem");
    await expect(out).toHaveCount(1);
    await expect(out.first()).toHaveText(new RegExp(`^${escape(names.plain)}\\s*Bez igrača\\s*Nije potvrdila\\s*Potvrdi dolazak$`));
    await expect(outList.getByRole("button", {name: `Potvrdi dolazak: ${names.plain}`})).toBeEnabled();

    // Tko igra večeras? (Sve ekipe): no Zabrana anywhere; the banned team is here (Otišli), the inactive one with Neaktivna
    await who.getByRole("button", {name: "Sve ekipe"}).click();
    const sheet = page.getByRole("dialog", {name: "Tko igra večeras?"});
    const row = (name: string) => sheet.getByRole("listitem", {name, exact: true});
    for (const name of Object.values(names)) await expect(row(name)).not.toContainText("Zabrana ·");
    await expect(row(names.banned)).toContainText(/Tu · \d{1,2}:\d{2}/);
    await expect(sheet.getByRole("button", {name: `Otišli: ${names.banned}`})).toBeEnabled();
    await expect(row(names.inactive)).toContainText("Neaktivna");
    await expect(row(names.inactive)).toContainText(/Tu · \d{1,2}:\d{2}/);
    await expect(sheet.getByRole("button", {name: `Otišli: ${names.inactive}`})).toBeEnabled();
    await expect(row(names.plain)).not.toContainText("Neaktivna");
    await expect(sheet.getByRole("button", {name: `Potvrdi dolazak: ${names.plain}`})).toBeEnabled();
    await healthy(page);
  } finally {
    await db.signupBan.deleteMany({where: {team_id: {in: ids}}});
    await db.league.deleteMany({where: {league_id: league.league_id}});
    await db.team.deleteMany({where: {team_id: {in: ids}}});
  }
});
