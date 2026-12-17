// Žalbe / prijedlozi on the computer (KNJIGA_ZALBI_PLAN.md, DECISIONS 167; canvas ZA3): the admin's menu item (under Admin) with
// the count of those waiting, the list and the picked complaint side by side, an answer from the right-hand pane that
// moves the complaint from Čekaju to Odgovorene; the player's menu has its own item of the same name (DECISIONS 177), never the admin's.
// The player is the second of the complaint specs' own (seed scenarios/zalbe.ts; the phone test has the first); their
// complaints are removed first, and the test resolves its own at the end.
import {zalbePlayer} from "../../helpers/zalbe";
import {expect, test} from "../../helpers/fixtures";

test("Žalbe na računalu: izbornik broji žalbe koje čekaju, žalba se otvara pokraj popisa i odgovor je seli u Odgovorene", async ({as, api, db, world, healthy}) => {
  const me = zalbePlayer(world, 1);
  await db.complaint.deleteMany({where: {player_id: me.id}});
  const title = `Stol bez karata ${Date.now()}`;
  const created = await (await api(me.username)).post("/api/zalbe", {data: {title, text: "Na stolu 2 nije bilo špila."}});
  expect(created.status()).toBe(201);
  const {id} = await created.json();

  const admin = await as("admin");
  await admin.goto("/zalbe");
  await admin.getByRole("button", {name: "Izbornik"}).click();
  const item = admin.getByRole("navigation", {name: "Glavni izbornik"}).getByRole("link", {name: /^Žalbe \/ prijedlozi/});
  await expect(item).toHaveAttribute("href", "/zalbe");
  await expect(item.getByLabel(/^\d+ novo$/)).toBeVisible();
  await admin.keyboard.press("Escape");

  await admin.getByRole("tabpanel").getByRole("button", {name: new RegExp(title)}).click();
  await expect(admin).toHaveURL(new RegExp(`/zalbe\\?z=${id}$`));
  const pane = admin.getByRole("region", {name: "Žalba"});
  await expect(pane.getByRole("heading", {name: title})).toBeVisible();
  await pane.getByLabel("Poruka").fill("Donosimo novi špil.");
  await pane.getByRole("button", {name: "Pošalji"}).click();
  await expect(pane.getByText("Donosimo novi špil.")).toBeVisible();
  // the answered complaint leaves Čekaju; under Odgovorene it is still the picked one
  await expect(admin.getByRole("tabpanel").getByRole("button", {name: new RegExp(title)})).toHaveCount(0);
  await admin.getByRole("tab", {name: "Odgovorene"}).click();
  await expect(admin.getByRole("tabpanel").getByRole("button", {name: new RegExp(title)})).toHaveAttribute("aria-current", "true");
  await pane.getByRole("button", {name: "Označi kao riješenu"}).click();
  await admin.getByRole("dialog").getByRole("button", {name: "Označi kao riješenu"}).click();
  await expect(pane.getByText(/Admin je zatvorio žalbu/)).toBeVisible();
  await healthy(admin);

  // the player's menu: one Žalbe / prijedlozi (its own, not the admin's), with the admin's unread answer counted
  const player = await as(me.username);
  await player.goto("/zalbe");
  await player.getByRole("button", {name: "Izbornik"}).click();
  const menu = player.getByRole("navigation", {name: "Glavni izbornik"});
  await expect(menu.getByRole("link", {name: /^Žalbe \/ prijedlozi/})).toHaveCount(1);
  await expect(menu.getByRole("link", {name: /^Žalbe \/ prijedlozi/}).getByLabel("1 novo")).toBeVisible();
  await healthy(player);
});
