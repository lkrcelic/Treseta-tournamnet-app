// Završeno natjecanje · liga (canvas NZ L1–L4 and MP1; DECISIONS 176): a played league night in Natjecanja · Završeno
// opens its start screen. The navy card is that night's: Vaša večer with the team's place of the night's table when it
// played, otherwise the night's winner. Under it the rows: Ukupni poredak, Okupljanja (that night's Dnevni poredak),
// Statistika (off: Uskoro dolazi), Moje partije while the league is the team's, Ekipe, Raspored. Moje partije has the
// team's tables by night, newest first, each night under "N. okupljanje".
import {expect, test} from "../../helpers/fixtures";
import {loadWorld} from "../../helpers/world";

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const day = (d: Date | null) => d!.toISOString().slice(0, 10);
// the app's +/− (formatChange): a real minus sign
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "0");
type Line = {team_id: number; team: {team_name: string}; rounds_played: number; wins: number; draws: number; losses: number; point_difference: number};

test("Završena večer lige: Vaša večer s mjestom iz Dnevnog poretka, kartice ispod, Statistika uskoro i Moje partije po okupljanjima", async ({as, app, db, world, healthy}) => {
  const page = await as("player");
  const {tonight} = loadWorld(app);
  const team = world.accounts.player.teams[0];
  const league = world.leagues.current;
  const rounds = await db.round.findMany({
    where: {leagueRounds: {some: {league_id: league.id}}, status: "PUBLISHED"},
    select: {round_date: true, team1_id: true, team2_id: true, open: true},
  });
  const past = Array.from(new Set(rounds.filter((r) => day(r.round_date) < tonight).map((r) => day(r.round_date)))).sort();
  const ours = (r: (typeof rounds)[number]) => r.team1_id === team || r.team2_id === team;
  const night = past.filter((d) => rounds.some((r) => day(r.round_date) === d && ours(r))).pop()!;
  expect(night, "the seed's team played a past night of the league").toBeTruthy();
  const ordinal = past.indexOf(night) + 1;

  // the night's place and record as Dnevni poredak lists them, the season place after it as Ukupni poredak of that
  // night does, and the player's rating change that night as Rejting has it
  const table = (await (await page.request.get(`/api/leagues/${league.id}/daily-standings?date=${night}`)).json()) as Line[];
  const place = table.findIndex((r) => Number(r.team_id) === team) + 1;
  expect(place).toBeGreaterThan(0);
  const line = table[place - 1];
  const {standings: overall} = (await (await page.request.get(`/api/leagues/${league.id}/standings?date=${night}`)).json()) as {standings: Line[]};
  const overallPlace = overall.findIndex((r) => Number(r.team_id) === team) + 1;
  expect(overallPlace).toBeGreaterThan(0);
  const rating = (await (await page.request.get(`/api/ratings/${world.accounts.player.id}`)).json()) as {history: {night: string; change: number}[]};
  const change = rating.history.find((h) => h.night === night)?.change;

  // Natjecanja · Završeno → the night's start screen
  await page.goto("/natjecanja?prikaz=zavrseno");
  await page
    .getByRole("tabpanel")
    .getByRole("link", {name: new RegExp(`^${escape(league.name)}, .*, ${ordinal}\\. okupljanje\\b`)})
    .click();
  await expect(page).toHaveURL(new RegExp(`/league/${league.id}/okupljanje/${night}$`));
  const hero = page.getByRole("region", {name: "Vaša večer"});
  await expect(hero).toContainText(new RegExp(`${place}\\. mjesto\\s*od ${table.length}`));
  await expect(hero).toContainText(`${ordinal}. okupljanje`);
  await expect(hero.getByRole("list", {name: "Rezultati"}).getByRole("listitem")).toHaveText([
    new RegExp(`^${Number(line.wins)}-${Number(line.draws)}-${Number(line.losses)}\\s*P · N · I$`),
    new RegExp(`^${escape(signed(Number(line.point_difference)))}\\s*razlika$`),
    new RegExp(`^${overallPlace}\\.\\s*ukupno$`),
  ]);
  expect(change, "the player is rated on a night the team played").toBeDefined();
  await expect(hero.getByRole("img", {name: `Promjena rejtinga ${signed(change!)}`})).toBeVisible();

  const rows = page.getByRole("navigation", {name: "Liga"});
  await expect(rows.getByRole("link")).toHaveText([/^Ukupni poredak/, /^Okupljanja/, /^Moje partije/, /^Ekipe/, /^Raspored/]);
  await expect(rows.getByRole("link", {name: /^Okupljanja/})).toHaveAttribute("href", `/league/${league.id}/daily-standings?date=${night}`);
  // Statistika is there, off (the user, 17.12.: "uskoro dolazi i disabled")
  await expect(rows.getByText("Statistika")).toBeVisible();
  await expect(rows.getByText("Uskoro dolazi")).toBeVisible();
  await healthy(page);

  // Podijeli copies the night's address (no share sheet in the test browser)
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", {name: "Podijeli"}).click();
  await expect(page.getByRole("status")).toHaveText("Poveznica je kopirana.");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url());

  // Moje partije: the season's tiles, and that night under its "N. okupljanje" with each closed table of the team
  await rows.getByRole("link", {name: /^Moje partije/}).click();
  await expect(page).toHaveURL(new RegExp(`/league/${league.id}/moje-partije$`));
  await expect(page.getByRole("heading", {name: "Moje partije", level: 1})).toBeVisible();
  const closed = rounds.filter((r) => ours(r) && !r.open && r.team1_id !== 0 && r.team2_id !== 0);
  await expect(page.getByRole("list", {name: "Sezona"})).toContainText(new RegExp(`^${closed.length}\\s*partij`));
  const group = page.getByRole("region", {name: `${ordinal}. okupljanje`});
  await expect(group.getByRole("listitem")).toHaveCount(closed.filter((r) => day(r.round_date) === night).length);
  await expect(group.getByRole("listitem").first()).toContainText(/^Kolo \d+ · Stol \d+(POBJEDA|PORAZ|NERIJEŠENO)/);
  await healthy(page);

  // Natrag goes back to the night
  await page.getByRole("button", {name: "Natrag"}).click();
  await expect(page).toHaveURL(new RegExp(`/league/${league.id}/okupljanje/${night}$`));
});

// The scenario league "E2E · Moje partije" (scenarios/tonight.ts): six teams played three past nights; the newcomer's
// team signed up after them. Only read.
test("Završena večer lige koju ekipa nije igrala: pobjednik večeri s drugim i trećim i tko vodi ligu; Moje partije ipak, kad je liga ekipina", async ({as, db, world, healthy}) => {
  const league = world.leagues.mojePartije;
  const tonight = league.tonight!;
  // the newest past night with three teams placed (each night has the teams that came)
  const rounds = await db.round.findMany({where: {leagueRounds: {some: {league_id: league.id}}, status: "PUBLISHED", round_date: {lt: new Date(tonight)}}, select: {round_date: true}});
  const nights = Array.from(new Set(rounds.map((r) => day(r.round_date)))).sort().reverse();
  const page = await as(world.accounts.newcomer.username);
  let date = "";
  let ranked: Line[] = [];
  for (const d of nights) {
    ranked = ((await (await page.request.get(`/api/leagues/${league.id}/daily-standings?date=${d}`)).json()) as Line[]).filter((l) => Number(l.rounds_played) > 0);
    if (ranked.length >= 3) {
      date = d;
      break;
    }
  }
  expect(date, "a past night of the scenario league with three teams placed").not.toBe("");
  const after = ((await (await page.request.get(`/api/leagues/${league.id}/standings?date=${date}`)).json()) as {standings: Line[]}).standings;
  const leagues = (await (await page.request.get("/api/leagues")).json()) as {league_id: number; ended: boolean}[];
  expect(leagues.find((l) => l.league_id === league.id)!.ended, "the scenario league has tonight to come").toBe(false);
  const record = (l: Line) => `${Number(l.wins)}-${Number(l.draws)}-${Number(l.losses)}`;

  // the newcomer: the night's winner (its team didn't play), and Moje partije (the league is its team's), empty
  await page.goto(`/league/${league.id}/okupljanje/${date}`);
  const hero = page.getByRole("region", {name: "Pobjednik večeri"});
  await expect(hero).toContainText(ranked[0].team.team_name);
  await expect(hero.getByRole("list", {name: "Drugo i treće mjesto"}).getByRole("listitem")).toHaveText([
    new RegExp(`^2\\.\\s*${escape(ranked[1].team.team_name)}\\s*${record(ranked[1])}$`),
    new RegExp(`^3\\.\\s*${escape(ranked[2].team.team_name)}\\s*${record(ranked[2])}$`),
  ]);
  await expect(hero).toContainText(`ukupno vodi ${after[0].team.team_name}`);
  await expect(page.getByRole("region", {name: "Vaša večer"})).toHaveCount(0);
  const rows = page.getByRole("navigation", {name: "Liga"});
  await expect(rows.getByRole("link", {name: /^Moje partije/})).toHaveAttribute("href", `/league/${league.id}/moje-partije`);
  await healthy(page);
  await rows.getByRole("link", {name: /^Moje partije/}).click();
  await expect(page).toHaveURL(new RegExp(`/league/${league.id}/moje-partije$`));
  await expect(page.getByText("Tvoja ekipa još nije odigrala nijednu partiju u ovoj ligi.")).toBeVisible();
  await healthy(page);

  // a player whose team isn't in the league: the same night, no Moje partije
  const other = await as("player");
  await other.goto(`/league/${league.id}/okupljanje/${date}`);
  await expect(other.getByRole("region", {name: "Pobjednik večeri"})).toContainText(ranked[0].team.team_name);
  const theirs = other.getByRole("navigation", {name: "Liga"});
  await expect(theirs.getByRole("link", {name: /^Okupljanja/})).toBeVisible();
  await expect(theirs.getByRole("link", {name: /^Moje partije/})).toHaveCount(0);
  await healthy(other);
});
