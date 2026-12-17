// Zajednica and Karta on the phone (REDESIGN_PLAN.md package 4, DECISIONS 113): the hub's rows, and the map of the places
// in use with Sve · Lige · Turniri, the search and the place's card (DECISIONS 116: no place picked as it opens, a pin
// opens the card, which pulls up and down). The seed's leagues and tournaments all play at Caffe bar Pitanik (its
// coordinates written by the seed); the test adds a place with a full Maps link and a tournament of its own there, so
// one place has league nights and tournaments coming and the other a tournament only. The map's style and tiles are
// never fetched in tests (helpers/fixtures.ts).
import type {Locator} from "@playwright/test";
import {day, expect, makeReady, pickTeams, publishNextKolo, removeTournament, test} from "../../helpers/c3";
import {nightEnd} from "../../helpers/nightEnd";
import {loadWorld} from "../../helpers/world";

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// an element's box once it has stopped moving: Karta's card slides in, then grows or shrinks to what it lists
async function settledBox(l: Locator): Promise<{x: number; y: number; width: number; height: number}> {
  let last = "";
  await expect
    .poll(
      async () => {
        const now = JSON.stringify(await l.boundingBox());
        const same = now === last && now !== "null";
        last = now;
        return same;
      },
      {intervals: [150]}
    )
    .toBe(true);
  return JSON.parse(last);
}

// a pin wholly on the 390×844 screen, below the search and the filter (the map fits every shown place there)
async function expectInView(pin: Locator, controls: Locator) {
  await expect
    .poll(
      async () => {
        const b = await pin.boundingBox();
        const c = await controls.boundingBox();
        return !!b && !!c && b.x >= 0 && b.x + b.width <= 390 && b.y >= c.y + c.height && b.y + b.height <= 844;
      },
      {message: "the pin is on the screen below the controls"}
    )
    .toBe(true);
}

test("Zajednica: igrač ima Igrače, Ekipe, Rejting i Kartu, a gost samo Kartu, koju otvara bez prijave, i sekciju Javi se adminu: Pitanja s imenom i brojem admina za sve, Žalbe / prijedlozi samo s prijavom", async ({as, healthy}) => {
  const page = await as("player");
  await page.goto("/zajednica");
  const rows = page.getByRole("navigation", {name: "Zajednica"});
  await expect(rows.getByRole("link", {name: /^Igrači/})).toHaveAttribute("href", "/players");
  await expect(rows.getByRole("link", {name: /^Ekipe/})).toHaveAttribute("href", "/teams");
  await expect(rows.getByRole("link", {name: /^Rejting/})).toHaveAttribute("href", "/ratings");
  await expect(rows.getByRole("link", {name: /^Karta/})).toHaveAttribute("href", "/zajednica/karta");
  // the last section, with its title and line: Pitanja and Žalbe / prijedlozi together (DECISIONS 177)
  const contact = page.getByRole("region", {name: "Javi se adminu"});
  await expect(contact.getByText("Žalbe, prijedlozi i pitanja za lige i turnire")).toBeVisible();
  await expect(contact.getByRole("button", {name: /^Pitanja/})).toBeVisible();
  await expect(contact.getByRole("link", {name: /^Žalbe \/ prijedlozi/})).toHaveAttribute("href", "/zalbe");
  // Žalbe / prijedlozi comes first, then Pitanja (the user, 17.12.)
  expect(await contact.locator("a, button").evaluateAll((els) => els.map((e) => e.textContent ?? ""))).toEqual([expect.stringMatching(/^Žalbe \/ prijedlozi/), expect.stringMatching(/^Pitanja/)]);
  await healthy(page);

  // a guest: no Igrači, Ekipe or Rejting (their pages need a login); Karta opens without one (a public page)
  const guest = await as("guest");
  await guest.goto("/zajednica");
  const hub = guest.getByRole("navigation", {name: "Zajednica"});
  await expect(hub.getByRole("link", {name: /^Karta/})).toBeVisible();
  for (const name of [/^Igrači/, /^Ekipe/, /^Rejting/]) await expect(hub.getByRole("link", {name})).toHaveCount(0);
  // Pitanja, for everyone: closed until tapped, then the admin's name and number to call or write on WhatsApp;
  // Žalbe / prijedlozi needs a login
  const questions = guest.getByRole("region", {name: "Javi se adminu"});
  await expect(questions.getByRole("link", {name: /^Žalbe/})).toHaveCount(0);
  const toggle = questions.getByRole("button", {name: /^Pitanja/});
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(questions.getByText("Lovro Krčelić")).toHaveCount(0);
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(questions.getByText("Za sve upite pošaljite WhatsApp poruku ili nazovite.")).toBeVisible();
  await expect(questions.getByText("Lovro Krčelić")).toBeVisible();
  await expect(questions.getByText("+385 99 571 3133")).toBeVisible();
  await expect(questions.getByRole("link", {name: "Nazovi"})).toHaveAttribute("href", "tel:+385995713133");
  await expect(questions.getByRole("link", {name: "WhatsApp"})).toHaveAttribute("href", "https://wa.me/385995713133");
  await toggle.click();
  await expect(questions.getByText("Lovro Krčelić")).toHaveCount(0);

  await hub.getByRole("link", {name: /^Karta/}).click();
  await expect(guest).toHaveURL(/\/zajednica\/karta$/);
  await expect(guest.getByRole("button", {name: /^Caffe bar Pitanik, /})).toBeVisible();
  // a guest's Tvoje on a place's card asks for a login that comes back to Karta
  await guest.getByRole("button", {name: /^Caffe bar Pitanik, /}).click();
  const guestCard = guest.getByRole("region", {name: "Caffe bar Pitanik"});
  await guestCard.getByRole("tablist", {name: "Natjecanja ovdje"}).getByRole("tab", {name: "Tvoje"}).click();
  await expect(guestCard.getByRole("tabpanel").getByRole("link", {name: "Prijavi se"})).toHaveAttribute("href", "/login?next=%2Fzajednica%2Fkarta");
  await healthy(guest);
});

test("Igrači i Ekipe na igračevom mobitelu: popis za čitanje bez uređivanja, traženje, red otvara igrača ili ekipu, Natrag vraća na popis s traženjem", async ({as, api, db, world, healthy}) => {
  // someone else with a team, found by their last name
  const other = await db.player.findFirstOrThrow({
    where: {id: {notIn: [world.accounts.player.id, world.accounts.partner.id]}, active: true, deleted_at: null, player_role: "PLAYER", last_name: {not: ""}, teamPlayers: {some: {}}},
    orderBy: {id: "asc"},
    select: {id: true, first_name: true, last_name: true, teamPlayers: {select: {team: {select: {team_id: true, team_name: true}}}}},
  });
  const name = `${other.first_name} ${other.last_name}`;
  const team = other.teamPlayers[0].team;

  // what a row of the list carries, and nothing else (no email, phone, birth date, role or account date); no account
  // that is off; the photo only where the viewer may see it (the player's own is for teammates: the partner sees it,
  // a player without a team doesn't)
  type Row = Record<string, unknown> & {id: number; photo_url: string | null};
  const listAs = async (who: string) => {
    const res = await (await api(who)).get("/api/players");
    expect(res.status()).toBe(200);
    return (await res.json()) as Row[];
  };
  const listed = await listAs("noTeam");
  const keys = ["active", "first_name", "id", "last_name", "name", "photo_url", "rating", "teams", "username"];
  expect(Array.from(new Set(listed.map((p) => Object.keys(p).sort().join(","))))).toEqual([keys.join(",")]);
  expect(listed.some((p) => p.id === other.id)).toBe(true);
  expect(listed.some((p) => p.id === world.accounts.inactive.id), "an account that is off").toBe(false);
  expect(listed.find((p) => p.id === world.accounts.player.id)?.photo_url, "not a teammate").toBeNull();
  expect((await listAs("partner")).find((p) => p.id === world.accounts.player.id)?.photo_url, "a teammate").toMatch(/^\/api\/players\/\d+\/photo/);

  const page = await as("player");
  await page.goto("/zajednica");
  await page.getByRole("navigation", {name: "Zajednica"}).getByRole("link", {name: /^Igrači/}).click();
  await expect(page).toHaveURL(/\/players$/);
  await expect(page.getByRole("heading", {level: 1, name: "Igrači"})).toBeVisible();
  // nothing of the admin's: no Pozovi igrača, no order switch, no tags
  await expect(page.getByRole("button", {name: /^Pozovi igrača/})).toHaveCount(0);
  await expect(page.getByRole("radiogroup", {name: "Poredak igrača"})).toHaveCount(0);
  const search = page.getByRole("searchbox", {name: "Traži igrača"});
  const list = page.getByRole("list", {name: "Igrači"});
  // the admin is a player in the list, without the admin's list's Admin tag
  await search.fill("Adminić");
  await expect(list.getByRole("link", {name: /^Ana Adminić/})).toBeVisible();
  await expect(list.getByText("Admin", {exact: true})).toHaveCount(0);
  await search.fill(other.last_name);
  await expect(list.getByRole("link", {name: new RegExp(`^${escape(name)}`)}).first()).toHaveAttribute("href", `/players/${other.id}`);
  await healthy(page);
  await list.getByRole("link", {name: new RegExp(`^${escape(name)}`)}).first().click();
  await expect(page).toHaveURL(new RegExp(`/players/${other.id}$`));
  await page.getByRole("button", {name: /^Natrag/}).click();
  await expect(page).toHaveURL(/\/players$/);
  await expect(page.getByRole("searchbox", {name: "Traži igrača"})).toHaveValue(other.last_name);

  // Ekipe: no Nova ekipa; a team opens its page
  await page.goto("/zajednica");
  await page.getByRole("navigation", {name: "Zajednica"}).getByRole("link", {name: /^Ekipe/}).click();
  await expect(page).toHaveURL(/\/teams$/);
  await expect(page.getByRole("heading", {level: 1, name: "Ekipe"})).toBeVisible();
  await expect(page.getByRole("button", {name: "Nova ekipa"})).toHaveCount(0);
  await page.getByRole("searchbox", {name: "Traži ekipu ili igrača"}).fill(team.team_name);
  const teams = page.getByRole("list", {name: "Ekipe"});
  await teams.getByRole("link", {name: new RegExp(`^${escape(team.team_name)}`)}).first().click();
  await expect(page).toHaveURL(new RegExp(`/teams/${team.team_id}$`));
  await healthy(page);
});

test("Karta: otvara se na svim mjestima bez odabrane lokacije; dodir na pin otvara karticu koja se povlači gore i dolje, a dodir na kartu ili povlačenje dolje je zatvara", async ({as, app, db, admin, tournaments, world, healthy}) => {
  // a place with a full Maps link (saving it reads the pin) and a tournament of the test's own there, in Čakovec, about
  // 90 km from the seed's Pitanik in Zagreb, so only a map fitted to both shows both
  const name = `A Čakovec ${Date.now()}`;
  const made = await admin.post("/api/locations", {data: {name, address: "Ilica 300, Zagreb", url: "https://www.google.com/maps/place/X/@46.38,16.43,17z/data=!3d46.3844!4d16.4339"}});
  expect(made.status(), await made.text()).toBe(201);
  const place = (await made.json()) as {location_id: number; on_map: boolean};
  expect(place.on_map, "the link's coordinates were read").toBe(true);
  const kup = await tournaments.make({name: "Kup na Karti", date: day(5), location_id: place.location_id});
  try {
    const page = await as("player");
    await page.goto("/zajednica/karta");
    const pitanik = page.getByRole("button", {name: "Caffe bar Pitanik, liga"});
    const ours = page.getByRole("button", {name: `${name}, turnir`});
    const filter = page.getByRole("radiogroup", {name: "Prikaz"});
    await expectInView(pitanik, filter);
    await expectInView(ours, filter);

    // the whole map, no place picked: no pin on, no card; a pin is one button with the place's name (MapLibre's
    // "Map marker" holder around it is no button)
    await expect(page.getByRole("button", {name: "Map marker"})).toHaveCount(0);
    await expect(page.getByRole("button", {pressed: true})).toHaveCount(0);
    await expect(page.getByRole("region", {name})).toHaveCount(0);
    await expect(page.getByRole("region", {name: "Caffe bar Pitanik"})).toHaveCount(0);

    // a tap on our pin: its card, with the tournament and Otvori u Kartama
    await ours.click();
    await expect(ours).toHaveAttribute("aria-pressed", "true");
    const card = page.getByRole("region", {name});
    await expect(card.getByRole("heading", {name})).toBeVisible();
    await expect(card).toContainText("Ilica 300, Zagreb");
    // Natjecanja's tabs and list for this place, Sljedeće first, by month
    await expect(card.getByRole("tablist", {name: "Natjecanja ovdje"}).getByRole("tab", {selected: true})).toHaveText("Sljedeće");
    await expect(card.getByRole("tabpanel").getByRole("link", {name: new RegExp(`^${escape(kup.name)}, `)})).toHaveAttribute("href", `/turniri/${kup.id}`);
    await expect(card.getByRole("tabpanel").getByRole("heading", {level: 2}).first()).toBeVisible();
    await expect(card.getByRole("link", {name: "Otvori u Kartama"})).toHaveAttribute("href", /^https:\/\/www\.google\.com\/maps\/place\//);
    await healthy(page);

    // pulled down by its handle and name: closed, the pin off again
    const grip = await settledBox(card.getByRole("heading", {name}));
    await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
    await page.mouse.down();
    await page.mouse.move(grip.x + grip.width / 2, grip.y + 260, {steps: 8});
    await page.mouse.up();
    await expect(card).toHaveCount(0);
    await expect(ours).toHaveAttribute("aria-pressed", "false");

    // Escape and the screen reader's Zatvori karticu close it too
    await ours.click();
    await expect(card).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(card).toHaveCount(0);
    await expect(ours).toHaveAttribute("aria-pressed", "false");
    await ours.click();
    const close = card.getByRole("button", {name: "Zatvori karticu"});
    await close.focus();
    await page.keyboard.press("Enter");
    await expect(card).toHaveCount(0);

    // Pitanik: every night of the league on its own date (the user, 29.11.: "svako okupljanje ima svoj datum") and the
    // seed's tournaments, more than half the screen holds; the map moves the pin above the card; the handle pulls the
    // card up to just under the controls and back to half
    await pitanik.click();
    const pitanikCard = page.getByRole("region", {name: "Caffe bar Pitanik"});
    const here = pitanikCard.getByRole("tabpanel");
    const nights = here.getByRole("link", {name: new RegExp(`^${escape(world.leagues.current.name)}, .*, Igraš$`)});
    await expect.poll(() => nights.count(), {message: "more than one night of the league"}).toBeGreaterThan(1);
    const names = await nights.evaluateAll((links) => links.map((l) => l.getAttribute("aria-label") ?? l.textContent));
    expect(new Set(names).size, "each night its own date").toBe(names.length);
    await expect(here.getByRole("link", {name: new RegExp(`^${escape(world.tournaments.open.name)}, `)})).toHaveAttribute("href", `/turniri/${world.tournaments.open.id}`);
    const halfBox = await settledBox(pitanikCard);
    expect(halfBox.height, "half the screen at most").toBeLessThanOrEqual(844 / 2);
    await expect.poll(async () => ((await pitanik.boundingBox())?.y ?? 9999) + ((await pitanik.boundingBox())?.height ?? 0), {message: "the pin above the card"}).toBeLessThanOrEqual(halfBox.y);
    // only the competitions scroll (the user, 29.11.): Otvori u Kartama stays at the card's foot while the list moves
    const open = pitanikCard.getByRole("link", {name: "Otvori u Kartama"});
    const openAt = await settledBox(open);
    expect(openAt.y + openAt.height, "Otvori u Kartama at the card's foot, on the screen").toBeLessThanOrEqual(844);
    const firstRow = here.getByRole("listitem").first();
    const firstAt = await settledBox(firstRow);
    await page.mouse.move(195, firstAt.y + firstAt.height / 2);
    await page.mouse.wheel(0, 600);
    await expect.poll(async () => (await firstRow.boundingBox())?.y ?? firstAt.y, {message: "the list scrolled"}).toBeLessThan(firstAt.y - 40);
    expect(await settledBox(open), "Otvori u Kartama didn't move").toEqual(openAt);
    await expect(pitanikCard.getByRole("heading", {name: "Caffe bar Pitanik"})).toBeInViewport();

    await pitanikCard.getByRole("button", {name: "Proširi karticu"}).click();
    await expect(pitanikCard.getByRole("button", {name: "Smanji karticu"})).toHaveAttribute("aria-expanded", "true");
    const fullBox = await settledBox(pitanikCard);
    expect(fullBox.height).toBeGreaterThan(halfBox.height + 40);
    const controls = await filter.boundingBox();
    expect(fullBox.y, "the pulled-up card stays under the controls").toBeGreaterThanOrEqual((controls?.y ?? 0) + (controls?.height ?? 0));
    await pitanikCard.getByRole("button", {name: "Smanji karticu"}).click();
    await expect(pitanikCard.getByRole("button", {name: "Proširi karticu"})).toHaveAttribute("aria-expanded", "false");
    expect(Math.round((await settledBox(pitanikCard)).height)).toBe(Math.round(halfBox.height));

    // Završeno: the finished tournament, the cancelled one (Otkazano), and the league's last night before tonight with
    // which gathering it was and the team's place that night or Rezultati, as Natjecanja · Završeno lists them
    const tabs = pitanikCard.getByRole("tablist", {name: "Natjecanja ovdje"});
    await tabs.getByRole("tab", {name: "Završeno"}).click();
    await expect(tabs.getByRole("tab", {selected: true})).toHaveText("Završeno");
    await expect(here.getByRole("link", {name: new RegExp(`^${escape(world.tournaments.finished.name)}, `)})).toHaveAttribute("href", `/turniri/${world.tournaments.finished.id}`);
    await expect(here.getByRole("link", {name: new RegExp(`^${escape(world.tournaments.cancelled.name)}, `)})).toHaveAccessibleName(/, Otkazano$/);
    await expect(here.getByRole("link", {name: new RegExp(`^${escape(world.tournaments.open.name)}, `)})).toHaveCount(0);
    const league = world.leagues.current;
    const {tonight} = loadWorld(app);
    const played = await db.round.findMany({where: {leagueRounds: {some: {league_id: league.id}}, round_date: {lt: new Date(tonight)}}, select: {round_date: true}, distinct: ["round_date"], orderBy: {round_date: "desc"}});
    const last = played[0].round_date!.toISOString().slice(0, 10);
    const lastNight = here.getByRole("link", {name: new RegExp(`^${escape(league.name)}, .*, ${played.length}\\. okupljanje · `)});
    await expect(lastNight).toHaveAccessibleName(await nightEnd(page, league.id, last, world.accounts.player.teams[0]));

    // a new tab starts at its top, not where the last one was scrolled to: Završeno scrolled, then Sljedeće (read
    // already, so its list is long at once)
    const scrolled = () => here.evaluate((panel) => panel.parentElement?.scrollTop ?? -1);
    const firstDone = await settledBox(here.getByRole("listitem").first());
    await page.mouse.move(195, firstDone.y + firstDone.height / 2);
    await page.mouse.wheel(0, 400);
    await expect.poll(scrolled, {message: "Završeno scrolled"}).toBeGreaterThan(0);
    await tabs.getByRole("tab", {name: "Sljedeće"}).click();
    await expect(here.getByRole("link", {name: new RegExp(`^${escape(world.tournaments.open.name)}, `)})).toBeVisible();
    expect(await here.evaluate((panel) => (panel.parentElement ? panel.parentElement.scrollHeight - panel.parentElement.clientHeight : 0)), "Sljedeće is longer than the card").toBeGreaterThan(0);
    expect(await scrolled(), "a new tab starts at its top").toBe(0);

    // Uživo: the dot on its tab while something is played here, and what is: the tournament being played
    await expect(tabs.getByRole("tab", {name: "Uživo uživo"})).toBeVisible();
    await tabs.getByRole("tab", {name: /^Uživo/}).click();
    await expect(tabs.getByRole("tab", {selected: true})).toHaveText("Uživo");
    await expect(here.getByRole("link", {name: new RegExp(`^${escape(world.tournaments.live.name)}, `)})).toHaveAttribute("href", `/turniri/${world.tournaments.live.id}`);

    // the tab stays as picked when another place is tapped: ours (found by the search, as the map moved Pitanik above
    // the card and Čakovec off the screen) has nothing played now
    await page.keyboard.press("Escape");
    await expect(pitanikCard).toHaveCount(0);
    const search = page.getByRole("searchbox", {name: "Traži lokaciju"});
    await search.fill("cakovec");
    await expectInView(ours, filter);
    await ours.click();
    const ourTabs = card.getByRole("tablist", {name: "Natjecanja ovdje"});
    await expect(ourTabs.getByRole("tab", {selected: true})).toHaveText("Uživo");
    await expect(card.getByRole("tabpanel")).toContainText("Trenutno se ništa ne igra.");
    // Tvoje on one place speaks of that place: the player isn't in our tournament
    await ourTabs.getByRole("tab", {name: "Tvoje"}).click();
    await expect(card.getByRole("tabpanel")).toContainText("Ovdje nisi prijavljen ni na jedno natjecanje koje dolazi.");
    await ourTabs.getByRole("tab", {name: "Sljedeće"}).click();
    await expect(card.getByRole("tabpanel").getByRole("link", {name: new RegExp(`^${escape(kup.name)}, `)})).toBeVisible();

    // a tap on the map away from the pins lets the place go
    await page.mouse.click(8, 260);
    await expect(card).toHaveCount(0);
    await search.fill("");

    // Lige: only Pitanik, no card until it is tapped, and then the league's night and no tournament
    await filter.getByRole("radio", {name: "Lige"}).click();
    await expect(filter.getByRole("radio", {name: "Lige"})).toHaveAttribute("aria-checked", "true");
    await expect(pitanik).toBeVisible();
    await expect(page.getByRole("button", {name: new RegExp(`^${escape(name)}, `)})).toHaveCount(0);
    await expect(pitanikCard).toHaveCount(0);
    await pitanik.click();
    await expect(here.getByRole("link", {name: new RegExp(`^${escape(world.leagues.current.name)}, `)}).first()).toHaveAttribute("href", `/league/${world.leagues.current.id}/standings`);
    await expect(here.getByRole("link", {name: new RegExp(`^${escape(world.tournaments.open.name)}, `)})).toHaveCount(0);

    // Turniri: both places, green, the map fitted to both again; the filter closed the card; Pitanik's lists its
    // tournaments and no league night
    await filter.getByRole("radio", {name: "Turniri"}).click();
    await expect(pitanikCard).toHaveCount(0);
    await expectInView(page.getByRole("button", {name: `${name}, turnir`}), filter);
    await expectInView(page.getByRole("button", {name: "Caffe bar Pitanik, turnir"}), filter);
    await page.getByRole("button", {name: "Caffe bar Pitanik, turnir"}).click();
    await expect(here.getByRole("link", {name: new RegExp(`^${escape(world.tournaments.open.name)}, `)})).toHaveAttribute("href", `/turniri/${world.tournaments.open.id}`);
    await expect(here.getByRole("link", {name: new RegExp(`^${escape(world.leagues.current.name)}, `)})).toHaveCount(0);
    // pulled up on the long Sljedeće, then a tab short enough for half (Uživo: the one tournament played) brings it to
    // half, and it stays half back on Sljedeće rather than springing up again
    await pitanikCard.getByRole("button", {name: "Proširi karticu"}).click();
    await expect(pitanikCard.getByRole("button", {name: "Smanji karticu"})).toHaveAttribute("aria-expanded", "true");
    await tabs.getByRole("tab", {name: /^Uživo/}).click();
    await expect(here.getByRole("link", {name: new RegExp(`^${escape(world.tournaments.live.name)}, `)})).toBeVisible();
    await expect(pitanikCard.getByRole("button", {name: /^(Proširi|Smanji) karticu$/})).toHaveCount(0);
    await tabs.getByRole("tab", {name: "Sljedeće"}).click();
    await expect(here.getByRole("link", {name: new RegExp(`^${escape(world.tournaments.open.name)}, `)})).toBeVisible();
    await expect(pitanikCard.getByRole("button", {name: "Proširi karticu"})).toHaveAttribute("aria-expanded", "false");

    // the search: by name without the Croatian letters, by address; nothing found says so. Typing lets the picked place
    // go, even when it is still shown.
    await filter.getByRole("radio", {name: "Sve"}).click();
    await ours.click();
    await expect(card).toHaveCount(1);
    await search.fill("cakovec");
    await expect(ours).toBeVisible();
    await expect(card).toHaveCount(0);
    await expect(ours).toHaveAttribute("aria-pressed", "false");
    await expect(pitanik).toHaveCount(0);
    await search.fill("ilica 1,");
    await expect(pitanik).toBeVisible();
    await expect(ours).toHaveCount(0);
    await search.fill("nema takvog mjesta");
    await expect(page.getByText("Nijedna lokacija ne odgovara traženju.")).toBeVisible();

    // Natrag: back to Zajednica
    await page.goto("/zajednica");
    await page.getByRole("navigation", {name: "Zajednica"}).getByRole("link", {name: /^Karta/}).click();
    await expect(page).toHaveURL(/\/zajednica\/karta$/);
    await page.getByRole("button", {name: /^Natrag/}).click();
    await expect(page).toHaveURL(/\/zajednica$/);
  } finally {
    await removeTournament(db, admin, kup.id);
    await admin.delete(`/api/locations/${place.location_id}`);
  }
});

test("Karta · Uživo: turnir koji na mjestu počne dok je kartica mjesta otvorena na Uživo dođe na sljedećem čitanju od 30 s", async ({as, db, admin, tournaments, healthy}) => {
  // a place of the test's own, in Varaždin, and a tournament of today there, ready to start
  const name = `A Varaždin ${Date.now()}`;
  const made = await admin.post("/api/locations", {data: {name, address: "Trg kralja Tomislava 1, Varaždin", url: "https://www.google.com/maps/place/X/@46.30,16.33,17z/data=!3d46.3057!4d16.3366"}});
  expect(made.status(), await made.text()).toBe(201);
  const place = (await made.json()) as {location_id: number};
  const kup = await makeReady(tournaments.make, admin, await pickTeams(db, 4), {name: "Kup koji počinje na Karti", location_id: place.location_id});
  try {
    const page = await as("player");
    await page.goto("/zajednica/karta");
    await page.getByRole("searchbox", {name: "Traži lokaciju"}).fill("varazdin");
    await page.getByRole("button", {name: `${name}, turnir`}).click();
    const card = page.getByRole("region", {name});
    const tabs = card.getByRole("tablist", {name: "Natjecanja ovdje"});
    const row = card.getByRole("tabpanel").getByRole("link", {name: new RegExp(`^${escape(kup.name)}, `)});
    await expect(row).toBeVisible();

    // Uživo, under a fake clock: nothing played here yet
    await page.clock.install();
    await tabs.getByRole("tab", {name: /^Uživo/}).click();
    await expect(tabs.getByRole("tab", {selected: true})).toHaveText("Uživo");
    await expect(card.getByRole("tabpanel")).toContainText("Trenutno se ništa ne igra.");

    // Kolo 1 comes out: the next read, 30 s on, brings the tournament and the dot, without a reload
    await publishNextKolo(admin, kup.id);
    await page.clock.fastForward(30_000);
    await expect(row).toBeVisible();
    await expect(tabs.getByRole("tab", {name: "Uživo uživo"})).toBeVisible();
    await healthy(page);
  } finally {
    await removeTournament(db, admin, kup.id);
    await admin.delete(`/api/locations/${place.location_id}`);
  }
});

test("Lokacije: mjesto bez koordinata piše zašto nije na Karti, a mjesto s njima ništa", async ({as, admin}) => {
  const stamp = Date.now();
  const noCoords = (await (await admin.post("/api/locations", {data: {name: `Bez koordinata ${stamp}`, address: null, url: "https://www.google.com/maps/place/Negdje"}})).json()) as {location_id: number; on_map: boolean};
  const noLink = (await (await admin.post("/api/locations", {data: {name: `Bez poveznice ${stamp}`, address: null, url: null}})).json()) as {location_id: number; on_map: boolean};
  expect([noCoords.on_map, noLink.on_map]).toEqual([false, false]);
  try {
    // the list says it too
    const list = (await (await admin.get("/api/locations")).json()) as {name: string; on_map: boolean}[];
    expect(list.find((l) => l.name === "Caffe bar Pitanik")?.on_map, "the seed's place is on Karta").toBe(true);
    const page = await as("admin");
    await page.goto("/lokacije");
    await expect(page.getByRole("button", {name: new RegExp(`^Bez koordinata ${stamp}`)})).toContainText("Nije na Karti: poveznica nije dala koordinate");
    await expect(page.getByRole("button", {name: new RegExp(`^Bez poveznice ${stamp}`)})).toContainText("Nije na Karti: nema poveznice na Google Maps");
    await expect(page.getByRole("button", {name: /^Caffe bar Pitanik/})).not.toContainText("Nije na Karti");
  } finally {
    await admin.delete(`/api/locations/${noCoords.location_id}`);
    await admin.delete(`/api/locations/${noLink.location_id}`);
  }
});
