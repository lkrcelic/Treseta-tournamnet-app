// Izreka dana (REDESIGN_PLAN.md decision 2 and answers 18, 40, 41; canvas BlokIzrekaBojaA, BlokIzrekaPoslano,
// BlokIzrekaPotpis): a logged-in player sends a saying from Blok, the admin approves it on the computer, and it is the
// saying of the day on Blok, for a guest too, with the author's @username; a refused one never shows.
import {expect, test} from "../../helpers/fixtures";
import {blokPlayers, desktopPage} from "../../helpers/blok";

test("igrač šalje izreke, admin jednu odobrava, a drugu odbija na računalu, a Blok pokazuje odobrenu kao izreku dana", async ({as, app, browser, db, world, healthy}) => {
  const [author] = blokPlayers(world, 12, 1);
  const text = `Tko ne napne, taj ne zna ${Date.now() % 100000}.`;
  await db.saying.deleteMany({where: {author_id: author.id}});
  // the saying of the day is one of the approved: the world's other approved sayings wait meanwhile, so this one is
  // today's, and get back their approval afterwards
  const others = await db.saying.findMany({where: {status: "APPROVED"}, select: {id: true, decided_at: true}});
  await db.saying.updateMany({where: {id: {in: others.map((o) => o.id)}}, data: {status: "PENDING", decided_at: null}});
  try {
    const page = await as(author.username);
    await page.goto("/blok/izreka");
    await page.getByRole("textbox", {name: "Izreka"}).fill(text);
    await page.getByRole("radio", {name: "Bate"}).click();
    await expect(page.getByRole("switch", {name: /Prikaži moj username/})).toHaveAttribute("aria-checked", "true");
    await page.getByRole("button", {name: "Pošalji izreku"}).click();
    await expect(page.getByRole("heading", {name: `Hvala, ${author.username}!`})).toBeVisible();
    await healthy(page);
    expect(await db.saying.count({where: {author_id: author.id, status: "PENDING", suit: "BATE"}})).toBe(1);
    // a second one, which the admin will refuse
    const other = `Ovu nitko neće vidjeti ${Date.now() % 100000}.`;
    await page.getByRole("button", {name: "Dodaj još jednu"}).click();
    await page.getByRole("textbox", {name: "Izreka"}).fill(other);
    await page.getByRole("button", {name: "Pošalji izreku"}).click();
    await expect(page.getByRole("heading", {name: `Hvala, ${author.username}!`})).toBeVisible();

    // the admin's Izreke, on the computer: Odobri
    const admin = await desktopPage(browser, app, world.accounts.admin.username);
    try {
      await admin.goto("/izreke");
      await admin.getByRole("button", {name: `Odobri: ${text}`}).click();
      await expect(admin.getByRole("region", {name: "Odlučene"}).getByText(`„${text}”`)).toBeVisible();
      await admin.getByRole("button", {name: `Odbij: ${other}`}).click();
      await expect(admin.getByRole("region", {name: "Odlučene"}).getByText(`„${other}”`)).toBeVisible();
      expect(await db.saying.findMany({where: {author_id: author.id}, select: {text: true, status: true}, orderBy: {id: "asc"}})).toEqual([
        {text, status: "APPROVED"},
        {text: other, status: "REJECTED"},
      ]);
    } finally {
      await admin.context().close();
    }

    // a guest whose phone has played a partija of Mi · Vi sees it on Blok, with the author
    const guest = await as("guest");
    await guest.goto("/blok/mi-vi/nova");
    await guest.getByRole("button", {name: "Kreni"}).click();
    await guest.goto("/blok");
    const card = guest.getByRole("region", {name: "Izreka dana"});
    await expect(card).toContainText(text);
    await expect(card).toContainText(`@${author.username}`);
    // a guest can't send one
    await expect(card.getByRole("link", {name: "Dodaj svoju izreku"})).toHaveCount(0);
  } finally {
    await db.saying.deleteMany({where: {author_id: author.id}});
    for (const o of others) await db.saying.update({where: {id: o.id}, data: {status: "APPROVED", decided_at: o.decided_at}});
  }
});

// Izreka dana's card (DECISIONS 144): the saying gets smaller by its length (23 px short, 15 px at the full 80
// characters) in a box that is always as high, so the card is as high for any saying; an author who hid their username
// is "@anonimni igrač", on Blok and in Nova izreka's preview, which is the same card.
test("Izreka dana je jednako visoka za kratku i punu izreku, a bez imena piše @anonimni igrač", async ({as, db, world, healthy}) => {
  const [author] = blokPlayers(world, 3, 1);
  const short = "Tko ne zove, taj ne pije.";
  const full = "Kad imaš napolu u ruci, nemoj se žuriti, već strpljivo čekaj da se partner javi.";
  expect(full.length).toBe(80);
  await db.saying.deleteMany({where: {author_id: author.id}});
  const others = await db.saying.findMany({where: {status: "APPROVED"}, select: {id: true, decided_at: true}});
  await db.saying.updateMany({where: {id: {in: others.map((o) => o.id)}}, data: {status: "PENDING", decided_at: null}});
  try {
    const mine = await db.saying.create({data: {text: short, suit: "SPADE", author_id: author.id, show_username: false, status: "APPROVED", decided_at: new Date()}});
    const guest = await as("guest");
    await guest.goto("/blok/mi-vi/nova");
    await guest.getByRole("button", {name: "Kreni"}).click();
    await guest.goto("/blok");
    const card = guest.getByRole("region", {name: "Izreka dana"});
    const saying = card.getByRole("paragraph");
    await expect(saying).toHaveText(`„${short}”`);
    await expect(card).toContainText("@anonimni igrač");
    await expect(saying).toHaveCSS("font-size", "23px");
    const shortHeight = (await card.boundingBox())!.height;

    await db.saying.update({where: {id: mine.id}, data: {text: full, show_username: true}});
    await guest.reload();
    await expect(saying).toHaveText(`„${full}”`);
    await expect(card).toContainText(`@${author.username}`);
    await expect(card).not.toContainText("anonimni");
    await expect(saying).toHaveCSS("font-size", "15px");
    // three lines of 15 px at most, and the card is not a pixel higher than with the short saying
    expect((await saying.boundingBox())!.height).toBeLessThanOrEqual(53);
    expect(Math.abs((await card.boundingBox())!.height - shortHeight)).toBeLessThan(1);
    await healthy(guest);

    // Nova izreka: the preview is the same card, "@anonimni igrač" once Prikaži moj username is off, and 80 at most
    const page = await as(author.username);
    await page.goto("/blok/izreka");
    await page.getByRole("textbox", {name: "Izreka"}).fill(`${full} i još`);
    await expect(page.getByRole("textbox", {name: "Izreka"})).toHaveValue(full);
    await expect(page.getByText("80 / 80")).toBeVisible();
    const preview = page.getByRole("region", {name: "Izreka dana"});
    await expect(preview).toContainText(`@${author.username}`);
    await page.getByRole("switch", {name: /Prikaži moj username/}).click();
    await expect(preview).toContainText("@anonimni igrač");
    await expect(preview.getByRole("paragraph")).toHaveCSS("font-size", "15px");
    await healthy(page);
  } finally {
    await db.saying.deleteMany({where: {author_id: author.id}});
    for (const o of others) await db.saying.update({where: {id: o.id}, data: {status: "APPROVED", decided_at: o.decided_at}});
  }
});
