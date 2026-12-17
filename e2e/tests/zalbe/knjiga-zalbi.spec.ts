// Žalbe / prijedlozi on the phone (KNJIGA_ZALBI_PLAN.md, DECISIONS 167; canvas Z3–Z7, ZA1–ZA2): a player writes a complaint
// from Zajednica, the admin finds it under Čekaju (Večer's Žalbe row counts it), answers, the player's Zajednica tab
// gets the dot and the row the count, the player reads and writes back, and the admin marks it resolved: the player can
// read it but not write. Expected values come from the plan's answers (thread, only the admin answers and closes,
// no editing, a count for the admin) and the canvas's texts.
// The player is the first of the complaint specs' own (seed scenarios/zalbe.ts); their earlier complaints are removed
// first, so every run (--repeat-each) starts with an empty list.
import {zalbePlayer} from "../../helpers/zalbe";
import {expect, test} from "../../helpers/fixtures";

test("Žalbe / prijedlozi: igrač šalje žalbu, admin odgovara, igrač vidi novi odgovor i piše natrag, admin je zatvara", async ({as, db, world, healthy}) => {
  const me = zalbePlayer(world, 0);
  await db.complaint.deleteMany({where: {player_id: me.id}});
  const title = `Krivi rezultat ${Date.now()}`;

  // the player: an empty list from Zajednica's last section (Javi se adminu, DECISIONS 177), then Nova žalba
  const player = await as(me.username);
  await player.goto("/zajednica");
  const row = player.getByRole("region", {name: "Javi se adminu"}).getByRole("link", {name: /^Žalbe \/ prijedlozi/});
  await expect(row).toContainText("Pošalji žalbu ili prijedlog adminu");
  await row.click();
  await expect(player).toHaveURL(/\/zalbe$/);
  await expect(player.getByText("Žalbe vidiš samo ti i admin.")).toBeVisible();
  await player.getByRole("button", {name: "Nova žalba"}).click();
  await expect(player).toHaveURL(/\/zalbe\/nova$/);
  // nothing goes without a title and a text
  await player.getByRole("button", {name: "Pošalji žalbu"}).click();
  await expect(player.getByText("Upiši naslov žalbe.")).toBeVisible();
  await player.getByLabel("Naslov").fill(title);
  await player.getByLabel("Što se dogodilo?").fill("Liga Srijeda, stol 4: upisano 41 : 32, a bilo je 32 : 41.");
  await player.getByRole("button", {name: "Pošalji žalbu"}).click();
  await expect(player).toHaveURL(/\/zalbe\/\d+$/);
  const id = Number(player.url().match(/\/zalbe\/(\d+)$/)![1]);
  await expect(player.getByRole("heading", {name: title})).toBeVisible();
  await expect(player.getByText("Čeka admina")).toBeVisible();
  await expect(player.getByRole("list", {name: "Poruke"}).getByRole("listitem").filter({hasText: "stol 4"})).toBeVisible();
  await healthy(player);

  // the admin: Večer's Žalbe row counts it, Čekaju lists it, the thread takes the answer
  const admin = await as("admin");
  await admin.goto("/");
  const adminRow = admin.getByRole("link", {name: /^Žalbe/});
  await expect(adminRow).toContainText(/\d+ čeka odgovor/);
  await adminRow.click();
  await expect(admin).toHaveURL(/\/zalbe$/);
  await expect(admin.getByRole("tab", {name: /Čekaju/})).toHaveAttribute("aria-selected", "true");
  await admin.getByRole("tabpanel").getByRole("link", {name: new RegExp(title)}).click();
  await expect(admin).toHaveURL(new RegExp(`/zalbe/${id}$`));
  await admin.getByLabel("Poruka").fill("Provjerit ću zapisnik i javiti.");
  await admin.getByRole("button", {name: "Pošalji"}).click();
  await expect(admin.getByRole("list", {name: "Poruke"}).getByText("Provjerit ću zapisnik i javiti.")).toBeVisible();
  await expect(admin.getByLabel("Poruka")).toHaveValue("");
  await healthy(admin);

  // the player: the dot on Zajednica and the count on the row, until the answer is opened
  await player.goto("/zajednica");
  await expect(player.getByRole("link", {name: "Zajednica, novi odgovor na žalbu"})).toBeVisible();
  await expect(row).toContainText("Novi odgovor na tvoju žalbu");
  await expect(row.getByLabel("1 novo")).toBeVisible();
  await row.click();
  await expect(player.getByRole("heading", {name: "Otvorene"})).toBeVisible();
  await player.getByRole("link", {name: new RegExp(title)}).click();
  await expect(player.getByText("Provjerit ću zapisnik i javiti.")).toBeVisible();
  await expect(player.getByText("Odgovoreno")).toBeVisible();
  await player.getByLabel("Poruka").fill("Hvala, imam i sliku zapisnika.");
  await player.getByRole("button", {name: "Pošalji"}).click();
  await expect(player.getByRole("list", {name: "Poruke"}).getByText("Hvala, imam i sliku zapisnika.")).toBeVisible();
  await expect(player.getByText("Čeka admina")).toBeVisible();
  await player.goto("/zajednica");
  await expect(player.getByRole("link", {name: "Zajednica"}).first()).toBeVisible();
  await expect(player.getByRole("link", {name: "Zajednica, novi odgovor na žalbu"})).toHaveCount(0);
  await expect(row).toContainText("1 žalba čeka odgovor admina");

  // the admin closes it (with a confirmation); it moves to Riješene
  await admin.reload();
  await expect(admin.getByText("Hvala, imam i sliku zapisnika.")).toBeVisible();
  await admin.getByRole("button", {name: "Označi kao riješenu"}).click();
  await admin.getByRole("dialog").getByRole("button", {name: "Označi kao riješenu"}).click();
  await expect(admin.getByText(/Admin je zatvorio žalbu/)).toBeVisible();
  await expect(admin.getByLabel("Poruka")).toHaveCount(0);
  await admin.goto("/zalbe");
  await admin.getByRole("tab", {name: "Riješene"}).click();
  await expect(admin.getByRole("tabpanel").getByRole("link", {name: new RegExp(title)})).toBeVisible();

  // the player reads it but can't write; a new question is a new complaint
  await player.goto(`/zalbe/${id}`);
  await expect(player.getByText("Žalba je riješena. Za novo pitanje otvori novu žalbu.")).toBeVisible();
  await expect(player.getByLabel("Poruka")).toHaveCount(0);
  await expect(player.getByRole("button", {name: "Nova žalba"})).toBeVisible();
  const status = await db.complaint.findUniqueOrThrow({where: {id}, select: {status: true, _count: {select: {messages: true}}}});
  expect(status).toEqual({status: "RESOLVED", _count: {messages: 3}});
  await healthy(player);
});
