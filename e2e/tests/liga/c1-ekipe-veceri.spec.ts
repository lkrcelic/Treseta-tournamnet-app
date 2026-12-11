// C1 · Ekipe večeri on the phone (DECISIONS 147): the admin makes tonight's night one for selected teams in Datumi ·
// Uredi večer (Tko igra ovu večer: Samo odabrane, Kvarta switched off), Datumi says how many play it; Kvarta's player
// sees the night in Natjecanja closed ("prijave zatvorene") and not under Tvoje, Adut's plays it (Igraš); Novo kolo
// says 2 of 3 are on tonight's list and Kvarta is off it, and Tko igra večeras? lists it last with Dodaj (M3, M4,
// DECISIONS 149): Dodaj puts it on the list, Potvrdi dolazak confirms it, and taken off again it keeps its Dolazak;
// back on the list, its player plays the night too. The league is the test's own
// (helpers/ekipeVeceri).
import {expect, test} from "../../helpers/fixtures";
import {dayMonth} from "../../helpers/makniVecer";
import {leagueNightNow, selectedLeague} from "../../helpers/ekipeVeceri";

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

test("Samo odabrane: ekipa izvan popisa večer vidi zatvorenu, a kad je admin doda u Novom kolu igra je", async ({as, db, world, healthy}) => {
  test.skip(leagueNightNow().nearEight, "08:00 starts another night while the test runs");
  const league = await selectedLeague(db, world.accounts.player.id);
  try {
    const admin = await as("admin");
    await admin.goto(`/league/${league.id}/manage?view=dates`);
    await admin.getByRole("button", {name: new RegExp(`${dayMonth(league.tonight)}.*Uredi večer`)}).click();
    const sheet = admin.getByRole("dialog", {name: /^Uredi večer/});
    const who = sheet.getByRole("group", {name: "Tko igra ovu večer"});
    await expect(who).toContainText("3 / 3 igra");
    await who.getByRole("radio", {name: "Samo odabrane"}).click();
    // the first of Ukupni poredak, all three here; Kvarta off by hand
    await expect(who.getByRole("switch", {name: league.kvarta.name})).toHaveAttribute("aria-checked", "true");
    await who.getByRole("switch", {name: league.kvarta.name}).click();
    await expect(who).toContainText("2 / 3 igra");
    // one place only
    await expect(sheet.getByRole("button", {name: "Dodaj drugu lokaciju"})).toBeDisabled();
    await sheet.getByRole("button", {name: "Spremi"}).click();
    await expect(sheet.getByRole("button", {name: "Spremljeno ✓"})).toBeVisible();
    await sheet.getByRole("button", {name: "Zatvori"}).click();
    await expect(admin.getByRole("button", {name: new RegExp(`${dayMonth(league.tonight)}.*Uredi večer`)})).toContainText("Igraju 2 ekipe");
    await healthy(admin);

    // Natjecanja: Kvarta's player sees the night closed, not under Tvoje; Adut's plays it
    const row = (page: Awaited<ReturnType<typeof as>>) => page.getByRole("tabpanel").getByRole("link", {name: new RegExp(`^${escape(league.name)}, \\S+${dayMonth(league.tonight)},`)});
    const kvarta = await as(league.kvarta.player.username);
    await kvarta.goto("/natjecanja");
    await expect(row(kvarta)).toHaveAccessibleName(/19:00 · prijave zatvorene · igraju 2 ekipe, Prijave zatvorene$/);
    await kvarta.goto("/natjecanja?prikaz=tvoje");
    await expect(kvarta.getByRole("tabpanel").getByRole("link", {name: new RegExp(`^${escape(league.name)},`)})).toHaveCount(1);
    await expect(row(kvarta)).toHaveCount(0);
    const adut = await as(league.adut.player.username);
    await adut.goto("/natjecanja");
    await expect(row(adut)).toHaveAccessibleName(/19:00 · igraju 2 ekipe · .* Kartaš, Igraš$/);

    // Novo kolo: the note says 2 of 3 are on tonight's list; Ne igra has the list's two (nobody is here yet) and Kvarta
    // is one line under them
    await admin.goto(`/league/${league.id}/manage?view=create`);
    const listNote = admin.getByRole("region", {name: "Večer samo za odabrane"});
    await expect(listNote).toContainText("Večer samo za odabrane · 2 od 3");
    const tonight = admin.getByRole("region", {name: "Tko igra večeras"});
    await expect(tonight.getByRole("status")).toHaveText(/^0 \/ 2\s*ekipa igra večeras$/);
    await expect(tonight.getByRole("list", {name: "Ekipe koje ne igraju"}).getByRole("listitem")).toHaveCount(2);
    await expect(tonight).toContainText("Nisu na popisu večeri: 1 ekipa.");
    // Tko igra večeras?: Kvarta last with Dodaj only, no Dolazak since it never came; on the list it has Makni, its
    // Dolazak and Potvrdi dolazak
    await tonight.getByRole("button", {name: "Promijeni"}).click();
    const teams = admin.getByRole("dialog", {name: "Tko igra večeras?"});
    const list = teams.getByRole("list", {name: "Ekipe lige"});
    const kvartaRow = teams.getByRole("listitem", {name: league.kvarta.name, exact: true});
    const onList = () => db.leagueNightSelected.count({where: {league_id: league.id, team_id: league.kvarta.id}});
    await expect(list).toContainText("Nisu na popisu večeri · 1");
    await expect(kvartaRow).not.toContainText("Nije potvrdila");
    await expect(kvartaRow.getByRole("button")).toHaveText(["Dodaj"]);
    await teams.getByRole("button", {name: `Dodaj na popis večeri: ${league.kvarta.name}`}).click();
    await expect(teams.getByRole("button", {name: `Makni s popisa večeri: ${league.kvarta.name}`})).toBeVisible();
    await expect(kvartaRow).toContainText("Nije potvrdila");
    await expect(list).not.toContainText("Nisu na popisu večeri");
    // the server has it on the list before its arrival is confirmed (it refuses a team off the list)
    await expect.poll(onList).toBe(1);
    await teams.getByRole("button", {name: `Potvrdi dolazak: ${league.kvarta.name}`}).click();
    await expect(kvartaRow).toContainText(/Tu · \d{1,2}:\d{2}/);
    await expect.poll(() => db.leagueArrival.count({where: {league_id: league.id, team_id: league.kvarta.id}})).toBe(1);
    // taken off again it keeps its arrival, shown with Dodaj only; Dodaj puts it back, here
    await teams.getByRole("button", {name: `Makni s popisa večeri: ${league.kvarta.name}`}).click();
    await expect(list).toContainText("Nisu na popisu večeri · 1");
    await expect(kvartaRow).toContainText(/Tu · \d{1,2}:\d{2}/);
    await expect(kvartaRow.getByRole("button")).toHaveText(["Dodaj"]);
    await expect.poll(onList).toBe(0);
    await teams.getByRole("button", {name: `Dodaj na popis večeri: ${league.kvarta.name}`}).click();
    await expect(teams.getByRole("button", {name: `Otišli: ${league.kvarta.name}`})).toBeVisible();
    await expect.poll(onList).toBe(1);
    await teams.getByRole("button", {name: "Gotovo"}).click();
    await expect(teams).toBeHidden();
    await expect(listNote).toContainText("Večer samo za odabrane · 3 od 3");
    await expect(tonight.getByRole("status")).toHaveText(/^1 \/ 3\s*ekipa igra večeras$/);
    await expect(tonight).not.toContainText("Nisu na popisu večeri");
    await healthy(admin);

    // Kvarta's player plays the night now
    await kvarta.goto("/natjecanja");
    await expect(row(kvarta)).toHaveAccessibleName(/, Igraš$/);
    await healthy(kvarta);
  } finally {
    await league.remove();
  }
});
