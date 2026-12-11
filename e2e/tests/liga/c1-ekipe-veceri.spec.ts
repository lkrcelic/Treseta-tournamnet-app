// C1 · Ekipe večeri on the phone (DECISIONS 147): the admin makes tonight's night one for selected teams in Datumi ·
// Uredi večer (Tko igra ovu večer: Samo odabrane, Kvarta switched off), Datumi says how many play it; Kvarta's player
// sees the night in Natjecanja closed ("prijave zatvorene") and not under Tvoje, Adut's plays it (Igraš); in Novo kolo
// Kvarta is among the teams that don't play as Izvan popisa, and a tap puts it on the list: then its player plays the
// night too. The league is the test's own (helpers/ekipeVeceri).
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

    // Novo kolo: Kvarta doesn't play, as Izvan popisa; a tap puts it on tonight's list
    await admin.goto(`/league/${league.id}/manage?view=create`);
    const out = admin.getByRole("list", {name: "Ekipe koje ne igraju"});
    await out.getByRole("button", {name: `${league.kvarta.name}, izvan popisa. Dodaj na popis večeri`}).click();
    await expect(out.getByRole("button", {name: new RegExp(`^${escape(league.kvarta.name)}, nije tu`)})).toBeVisible();
    await expect(admin.getByRole("region", {name: "Tko igra večeras"})).toContainText("0 / 3");
    await healthy(admin);

    // Kvarta's player plays the night now
    await kvarta.goto("/natjecanja");
    await expect(row(kvarta)).toHaveAccessibleName(/, Igraš$/);
    await healthy(kvarta);
  } finally {
    await league.remove();
  }
});
