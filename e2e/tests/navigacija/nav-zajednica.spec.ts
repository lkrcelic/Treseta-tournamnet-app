// Zajednica and Karta on the phone (REDESIGN_PLAN.md package 4, DECISIONS 113): the hub's rows, and the map of the places
// in use with Sve · Lige · Turniri, the search and the place's card. The seed's leagues and tournaments all play at
// Caffe bar Pitanik (its coordinates written by the seed); the test adds a place with a full Maps link and a tournament
// of its own there, so one place has league nights and tournaments coming and the other a tournament only. The map's
// tiles are never fetched in tests (helpers/fixtures.ts).
import {day, expect, removeTournament, test} from "../../helpers/c3";

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

test("Zajednica: igrač ima Rejting i Kartu, Igrači i Ekipe ima tko ih smije otvoriti (organizator), a gost otvara Kartu bez prijave", async ({as, healthy}) => {
  const page = await as("player");
  await page.goto("/zajednica");
  const rows = page.getByRole("navigation", {name: "Zajednica"});
  await expect(rows.getByRole("link", {name: /^Rejting/})).toHaveAttribute("href", "/ratings");
  await expect(rows.getByRole("link", {name: /^Karta/})).toHaveAttribute("href", "/zajednica/karta");
  await expect(rows.getByRole("link", {name: /^Igrači/})).toHaveCount(0);
  await expect(rows.getByRole("link", {name: /^Ekipe/})).toHaveCount(0);
  await healthy(page);

  const organizer = await as("organizer");
  await organizer.goto("/zajednica");
  const theirs = organizer.getByRole("navigation", {name: "Zajednica"});
  await expect(theirs.getByRole("link", {name: /^Igrači/})).toHaveAttribute("href", "/players");
  await expect(theirs.getByRole("link", {name: /^Ekipe/})).toHaveAttribute("href", "/teams");
  await healthy(organizer);

  // a guest: no Rejting; Karta opens without a login (a public page)
  const guest = await as("guest");
  await guest.goto("/zajednica");
  const hub = guest.getByRole("navigation", {name: "Zajednica"});
  await expect(hub.getByRole("link", {name: /^Rejting/})).toHaveCount(0);
  await hub.getByRole("link", {name: /^Karta/}).click();
  await expect(guest).toHaveURL(/\/zajednica\/karta$/);
  await expect(guest.getByRole("button", {name: /^Caffe bar Pitanik, /})).toBeVisible();
  await healthy(guest);
});

test("Karta: Lige ostavlja mjesta s večeri lige koja dolazi, Turniri ona s turnirom; kartica mjesta nabraja što ondje dolazi; traženje radi i bez č", async ({as, db, admin, tournaments, world, healthy}) => {
  // a place with a full Maps link (saving it reads the pin) and a tournament of the test's own there
  const name = `A Čakovec ${Date.now()}`;
  const made = await admin.post("/api/locations", {data: {name, address: "Ilica 300, Zagreb", url: "https://www.google.com/maps/place/X/@45.81,15.93,17z/data=!3d45.8102!4d15.9301"}});
  expect(made.status(), await made.text()).toBe(201);
  const place = (await made.json()) as {location_id: number; on_map: boolean};
  expect(place.on_map, "the link's coordinates were read").toBe(true);
  const kup = await tournaments.make({name: "Kup na Karti", date: day(5), location_id: place.location_id});
  try {
    const page = await as("player");
    await page.goto("/zajednica/karta");
    const pitanik = page.getByRole("button", {name: "Caffe bar Pitanik, liga"});
    const ours = page.getByRole("button", {name: `${name}, turnir`});
    await expect(pitanik).toBeVisible();
    await expect(ours).toBeVisible();

    // the card opens on the first place with something coming (by name, ours), its tournament and Otvori u Kartama
    const card = page.getByRole("region", {name});
    await expect(card.getByRole("heading", {name})).toBeVisible();
    await expect(card).toContainText("Ilica 300, Zagreb");
    await expect(card.getByRole("list", {name: "Natjecanja ovdje"}).getByRole("link", {name: new RegExp(`^${escape(kup.name)}, `)})).toHaveAttribute("href", `/turniri/${kup.id}`);
    await expect(card.getByRole("link", {name: "Otvori u Kartama"})).toHaveAttribute("href", /^https:\/\/www\.google\.com\/maps\/place\//);
    await healthy(page);

    // Lige: only Pitanik, whose card lists the league's nights and no tournament
    const filter = page.getByRole("radiogroup", {name: "Prikaz"});
    await filter.getByRole("radio", {name: "Lige"}).click();
    await expect(filter.getByRole("radio", {name: "Lige"})).toHaveAttribute("aria-checked", "true");
    await expect(page.getByRole("button", {name: "Caffe bar Pitanik, liga"})).toBeVisible();
    await expect(page.getByRole("button", {name: new RegExp(`^${escape(name)}, `)})).toHaveCount(0);
    const pitanikCard = page.getByRole("region", {name: "Caffe bar Pitanik"}).getByRole("list", {name: "Natjecanja ovdje"});
    await expect(pitanikCard.getByRole("link", {name: new RegExp(`^${escape(world.leagues.current.name)}, .*, Igraš$`)}).first()).toHaveAttribute("href", `/league/${world.leagues.current.id}/standings`);
    await expect(pitanikCard.getByRole("link", {name: new RegExp(`^${escape(world.tournaments.open.name)}, `)})).toHaveCount(0);

    // Turniri: both places, green; Pitanik's card lists its tournaments and no league night
    await filter.getByRole("radio", {name: "Turniri"}).click();
    await expect(page.getByRole("button", {name: `${name}, turnir`})).toBeVisible();
    await page.getByRole("button", {name: "Caffe bar Pitanik, turnir"}).click();
    await expect(pitanikCard.getByRole("link", {name: new RegExp(`^${escape(world.tournaments.open.name)}, `)})).toHaveAttribute("href", `/turniri/${world.tournaments.open.id}`);
    await expect(pitanikCard.getByRole("link", {name: new RegExp(`^${escape(world.leagues.current.name)}, `)})).toHaveCount(0);

    // the search: by name without the Croatian letters, by address; nothing found says so
    await filter.getByRole("radio", {name: "Sve"}).click();
    const search = page.getByRole("searchbox", {name: "Traži lokaciju"});
    await search.fill("cakovec");
    await expect(ours).toBeVisible();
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
    await removeTournament(admin, db, kup.id);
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
