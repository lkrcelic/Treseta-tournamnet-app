// Natjecanja on the phone (REDESIGN_PLAN.md package 3, DECISIONS 112): leagues and tournaments in one list, tabs
// Tvoje · Sljedeće · Uživo · Završeno by month, a state on each row. On the seed: the player's team plays in the current
// league, whose night tonight is being played with the player's table open (tables.playerTonight); the seed keeps it out
// of the played tournaments (the team's place is nav-natjecanja-zavrseno's), and a Kolo coming out while Uživo is open is
// nav-natjecanja-uzivo's.
import {expect, test} from "../../helpers/fixtures";
import type {Db} from "../../helpers/db";
import {loadWorld} from "../../helpers/world";
import type {LeagueNightRow} from "../../../src/app/_interfaces/league";

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// what a tournament's row says for this team: Igraš, Čekanje on the waiting list, else as the tournament stands
async function stateFor(db: Db, teamId: number, tournamentId: number, otherwise: string): Promise<string> {
  const entry = await db.tournamentTeam.findUnique({where: {tournament_id_team_id: {tournament_id: tournamentId, team_id: teamId}}});
  return entry ? (entry.status === "WAITING" ? "Popunjeno, lista čekanja" : "Igraš") : otherwise;
}

test("Natjecanja: Sljedeće ima turnire i svaku sljedeću večer lige s vremenom i mjestom, po mjesecima; Tvoje samo igračeva natjecanja", async ({as, api, app, db, world, healthy}) => {
  const page = await as("player");
  const team = world.accounts.player.teams[0];
  const {tonight} = loadWorld(app);
  await page.goto("/natjecanja");
  const tabs = page.getByRole("tablist", {name: "Prikaz natjecanja"});
  await expect(tabs.getByRole("tab", {selected: true})).toHaveText("Sljedeće");
  // the four tabs fit the phone's width, as drawn
  await expect(tabs.getByRole("tab", {name: "Završeno"})).toBeInViewport({ratio: 1});
  const panel = page.getByRole("tabpanel");

  // the player's league: one row a coming night that has its time and its place (answer 22), Igraš, and (for now,
  // answer 21) it opens the league's standings
  const league = world.leagues.current;
  const nights = (await (await (await api("guest")).get(`/api/leagues/${league.id}/nights`)).json()) as LeagueNightRow[];
  const coming = nights.filter((n) => n.date > tonight && n.time && n.place);
  expect(coming.length, "the seed's league has coming nights").toBeGreaterThan(1);
  const rows = panel.getByRole("link", {name: new RegExp(`^${escape(league.name)}, .*, Igraš$`)});
  await expect(rows).toHaveCount(coming.length);
  await expect(rows.first()).toHaveAttribute("href", `/league/${league.id}/standings`);
  // by month: the first coming night's month is a section of its own
  const month = ["Siječanj", "Veljača", "Ožujak", "Travanj", "Svibanj", "Lipanj", "Srpanj", "Kolovoz", "Rujan", "Listopad", "Studeni", "Prosinac"][Number(coming[0].date.slice(5, 7)) - 1];
  await expect(panel.getByRole("region", {name: month}).getByRole("link", {name: new RegExp(`^${escape(league.name)}, `)}).first()).toBeVisible();

  // tournaments to come: open (Prijavi), full with a waiting list (Čekanje), closed sign-ups, unless the team is in
  for (const [key, otherwise] of [
    ["open", "Prijave otvorene"],
    ["fullWaiting", "Popunjeno, lista čekanja"],
    ["closed", "Prijave zatvorene"],
  ] as const) {
    const t = world.tournaments[key];
    const row = panel.getByRole("link", {name: new RegExp(`^${escape(t.name)}, `)});
    await expect(row).toHaveAccessibleName(new RegExp(`, ${escape(await stateFor(db, team, t.id, otherwise))}$`));
    await expect(row).toHaveAttribute("href", `/turniri/${t.id}`);
  }
  await healthy(page);

  // Tvoje: the same list, only what the player's team is in; it stays in the address
  await tabs.getByRole("tab", {name: "Tvoje"}).click();
  await expect(page).toHaveURL(/\/natjecanja\?prikaz=tvoje$/);
  const mine = page.getByRole("tabpanel").getByRole("link");
  // the player's tournaments to come, as the server lists them for the player
  const cards = (await (await (await api("player")).get("/api/tournaments")).json()) as {me: unknown; phase: string; date: string}[];
  // a tournament's day lasts until 08:00, as a league night (DECISIONS 104, tournamentDays): read by the night
  const theirs = cards.filter((c) => c.me != null && c.phase === "upcoming" && c.date >= tonight).length;
  await expect(mine).toHaveCount(coming.length + theirs);
  for (const name of await mine.evaluateAll((links) => links.map((l) => l.getAttribute("aria-label") ?? ""))) expect(name).toMatch(/, (Igraš|Popunjeno, lista čekanja)$/);
  await expect(page.getByRole("tabpanel").getByRole("link", {name: new RegExp(`^${escape(world.tournaments.closed.name)}, `)})).toHaveCount(0);

  // a row opens the tournament; Natrag comes back to the same tab
  await tabs.getByRole("tab", {name: "Sljedeće"}).click();
  await page.getByRole("tabpanel").getByRole("link", {name: new RegExp(`^${escape(world.tournaments.open.name)}, `)}).click();
  await expect(page).toHaveURL(new RegExp(`/turniri/${world.tournaments.open.id}$`));
  await healthy(page);
});

test("Natjecanja · Uživo: večeras liga igrača sa Stol N, ostalo što se igra s Prati; crvena točka na kartici Uživo", async ({as, db, world, healthy}) => {
  const page = await as("player");
  await page.goto("/natjecanja?prikaz=uzivo");
  const tabs = page.getByRole("tablist", {name: "Prikaz natjecanja"});
  await expect(tabs.getByRole("tab", {selected: true})).toHaveText("Uživo");
  await expect(tabs.getByRole("tab", {name: "Uživo uživo"})).toBeVisible();
  const panel = page.getByRole("tabpanel");
  await expect(panel.getByRole("region", {name: "Danas"})).toBeVisible();

  // the player's league tonight: the table they sit at, opening tonight's Dnevni poredak
  const round = await db.round.findUniqueOrThrow({where: {id: world.tables.playerTonight.roundId}});
  const league = panel.getByRole("link", {name: new RegExp(`^${escape(world.leagues.current.name)}, `)});
  await expect(league).toHaveAccessibleName(new RegExp(`, Igraš, stol ${round.table_number}$`));
  await expect(league).toHaveAttribute("href", `/league/${world.leagues.current.id}/daily-standings`);
  // the tournament being played, which the player's team isn't in: Prati
  const live = world.tournaments.live;
  const team = world.accounts.player.teams[0];
  const inLive = await db.tournamentTeam.count({where: {tournament_id: live.id, team_id: team}});
  await expect(panel.getByRole("link", {name: new RegExp(`^${escape(live.name)}, `)})).toHaveAccessibleName(inLive ? /, (Igraš|Igraš, stol \d+)$/ : /, Prati uživo$/);
  await healthy(page);

  await league.click();
  await expect(page).toHaveURL(new RegExp(`/league/${world.leagues.current.id}/daily-standings$`));
});

test("Natjecanja · Završeno: najnovije prvo, mjesto ekipe ili Rezultati, Otkazano; večer lige kaže koje je okupljanje i otvara svoj Dnevni poredak", async ({as, app, db, world, healthy}) => {
  const page = await as("player");
  const {tonight} = loadWorld(app);
  await page.goto("/natjecanja?prikaz=zavrseno");
  const panel = page.getByRole("tabpanel");
  const team = world.accounts.player.teams[0];

  const finished = world.tournaments.finished;
  const place = (await db.tournamentTeam.count({where: {tournament_id: finished.id, team_id: team}})) ? /, Vaše mjesto: \d+\.$/ : /, Rezultati$/;
  await expect(panel.getByRole("link", {name: new RegExp(`^${escape(finished.name)}, `)})).toHaveAccessibleName(place);
  await expect(panel.getByRole("link", {name: new RegExp(`^${escape(world.tournaments.cancelled.name)}, `)})).toHaveAccessibleName(/, Otkazano$/);

  // the league's last night before tonight: which gathering of the league it was (the nights it gathered, a Kolo each),
  // the team's place that night or Rezultati, its Dnevni poredak
  const league = world.leagues.current;
  const played = await db.round.findMany({where: {leagueRounds: {some: {league_id: league.id}}, round_date: {lt: new Date(tonight)}}, select: {round_date: true}, distinct: ["round_date"], orderBy: {round_date: "desc"}});
  const last = played[0].round_date!.toISOString().slice(0, 10);
  const row = panel.getByRole("link", {name: new RegExp(`^${escape(league.name)}, .*, ${played.length}\\. okupljanje · `)});
  await expect(row).toHaveAttribute("href", `/league/${league.id}/daily-standings?date=${last}`);
  await expect(row).toHaveAccessibleName(await nightEnd(page, league.id, last, team));
  await healthy(page);

  // a row opens its page, and Natrag comes back to Završeno
  await panel.getByRole("link", {name: new RegExp(`^${escape(finished.name)}, `)}).click();
  await expect(page).toHaveURL(new RegExp(`/turniri/${finished.id}$`));
  await page.getByRole("button", {name: "Natrag"}).click();
  await expect(page).toHaveURL(/\/natjecanja\?prikaz=zavrseno$/);
  await expect(page.getByRole("tablist", {name: "Prikaz natjecanja"}).getByRole("tab", {selected: true})).toHaveText("Završeno");
});

test("Natjecanja · Završeno: večer lige koju je ekipa igrala kaže njeno mjesto te večeri iz Dnevnog poretka, a večer lige koju nije igrala Rezultati", async ({as, app, db, world, healthy}) => {
  const page = await as("player");
  const {tonight} = loadWorld(app);
  const team = world.accounts.player.teams[0];
  const day = (d: Date | null) => d!.toISOString().slice(0, 10);
  // a league's past nights, oldest first (a row says which gathering it was), and those the team sat at a table of
  const pastNights = async (leagueId: number) => {
    const rounds = await db.round.findMany({where: {leagueRounds: {some: {league_id: leagueId}}, status: "PUBLISHED", round_date: {lt: new Date(tonight)}}, select: {round_date: true, team1_id: true, team2_id: true}});
    const all = Array.from(new Set(rounds.map((r) => day(r.round_date)))).sort();
    const ours = all.filter((d) => rounds.some((r) => day(r.round_date) === d && (r.team1_id === team || r.team2_id === team)));
    return {all, ours};
  };
  await page.goto("/natjecanja?prikaz=zavrseno");
  const panel = page.getByRole("tabpanel");
  const rowOf = (league: {name: string}, all: string[], date: string) =>
    panel.getByRole("link", {name: new RegExp(`^${escape(league.name)}, .*, ${all.indexOf(date) + 1}\\. okupljanje\\b`)});

  // the newest night of the current league the team played: its place that night
  const current = world.leagues.current;
  const mine = await pastNights(current.id);
  expect(mine.ours.length, "the seed's team played past nights of the league").toBeGreaterThan(0);
  const played = mine.ours[mine.ours.length - 1];
  const placed = await nightEnd(page, current.id, played, team);
  expect(placed.source, "the team played that night: it has a place").toContain("Vaše mjesto");
  await expect(rowOf(current, mine.all, played)).toHaveAccessibleName(placed);
  await expect(rowOf(current, mine.all, played)).toHaveAttribute("href", `/league/${current.id}/daily-standings?date=${played}`);

  // a league's night the team didn't play (the seed's team plays every night of its own league; the E2E leagues don't
  // have it): Rezultati
  let other: {league: {id: number; name: string}; all: string[]; date: string} | null = null;
  for (const league of [world.leagues.arrival, world.leagues.scorepad, world.leagues.newRound]) {
    const nights = await pastNights(league.id);
    const date = nights.all.filter((d) => !nights.ours.includes(d)).pop();
    if (date) {
      other = {league, all: nights.all, date};
      break;
    }
  }
  expect(other, "a past league night without the team").not.toBeNull();
  expect((await nightEnd(page, other!.league.id, other!.date, team)).source).toContain("Rezultati");
  await expect(rowOf(other!.league, other!.all, other!.date)).toHaveAccessibleName(/, Rezultati$/);
  await healthy(page);
});

// what a past night's row ends with for the team: its place as that night's Dnevni poredak lists it (read as the player),
// or Rezultati when it didn't play a Kolo of it
async function nightEnd(page: import("@playwright/test").Page, leagueId: number, date: string, team: number): Promise<RegExp> {
  const res = await page.request.get(`/api/leagues/${leagueId}/daily-standings?date=${date}`);
  expect(res.status()).toBe(200);
  const rows = (await res.json()) as {team_id: number; rounds_played: unknown}[];
  const at = rows.findIndex((r) => Number(r.team_id) === team);
  return at >= 0 && Number(rows[at].rounds_played) > 0 ? new RegExp(`, Vaše mjesto: ${at + 1}\\.$`) : /, Rezultati$/;
}

test("Natjecanja kao gost: Sljedeće bez Igraš, a Tvoje traži prijavu", async ({as, world, healthy}) => {
  const page = await as("guest");
  await page.goto("/natjecanja");
  const panel = page.getByRole("tabpanel");
  await expect(panel.getByRole("link", {name: new RegExp(`^${escape(world.tournaments.open.name)}, `)})).toBeVisible();
  // the leagues' nights come in after the tournaments: wait for them before looking for Igraš
  await expect(panel.getByRole("link", {name: new RegExp(`^${escape(world.leagues.current.name)}, `)}).first()).toBeVisible();
  await expect(panel.getByRole("link", {name: /, Igraš$/})).toHaveCount(0);
  await page.getByRole("tablist", {name: "Prikaz natjecanja"}).getByRole("tab", {name: "Tvoje"}).click();
  await expect(page.getByRole("tabpanel").getByRole("link", {name: "Prijavi se"})).toHaveAttribute("href", "/login?next=%2Fnatjecanja%3Fprikaz%3Dtvoje");
  await healthy(page);
});
