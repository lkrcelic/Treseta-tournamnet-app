// Trešeta blok with the app's teams (Bela's REDESIGN_PLAN.md package 5; canvas BlokEkipe, BlokEkipe2, BlokEkipe3,
// BlokEkipePostavke, BlokPoziv, BlokSpEkipe, BlokSpEkipeKraj, BlokKraj, BlokPovijest; answers 23, 34, 35, 39): a
// player picks their team and the opponents, the target, who plays, and the partija is played from both teams' phones
// (a hand saved from the other phone meanwhile makes the entry ask first), Završi partiju, the win screen, the next
// partija of the serija and Povijest.
// A player of a team adds a teammate on the team's page. The teams are the test's own, taken away after it.
import {expect, test} from "../../helpers/fixtures";
import {blokPlayers, blokTeam, dropTeams, enterHand, handRow} from "../../helpers/blok";

const PREFIX = "Blok e2e ";

test("ekipe iz aplikacije: Tko igra, igre s oba mobitela, pitanje za igru s druge naprave, Završi partiju, pobjeda, nova partija serije i Povijest", async ({as, db, world, healthy}) => {
  await dropTeams(db, PREFIX);
  const [a1, a2, b1, b2] = blokPlayers(world, 4, 4);
  const ours = await blokTeam(db, `${PREFIX}Asovi`, [a1.id, a2.id]);
  const theirs = await blokTeam(db, `${PREFIX}Baje`, [b1.id, b2.id]);
  try {
    const page = await as(a1.username);
    await page.goto("/blok/nova");
    await page.getByRole("link", {name: /Ekipe iz aplikacije/}).click();
    // one team of their own: it starts at the opponent (note c3)
    await expect(page).toHaveURL(/korak=protivnik/);
    await expect(page.getByRole("button", {name: `Tvoja ekipa: ${ours.name}, promijeni`})).toBeVisible();
    await page.getByRole("button", {name: new RegExp(`^${theirs.name}`)}).click();
    await page.getByRole("button", {name: "Kreni"}).click();
    await page.getByRole("radiogroup", {name: "Igra se do"}).getByRole("radio", {name: "31"}).click();
    await page.getByRole("button", {name: "Dalje"}).click();
    // Tko igra ovu partiju?: the two players a team, then Započni igru
    await expect(page.getByRole("heading", {name: "Tko igra ovu partiju?"})).toBeVisible();
    await page.getByRole("button", {name: "Započni igru"}).click();
    await expect(page).toHaveURL(/\/blok\/partija\/\d+$/);
    const gameId = Number(page.url().split("/").pop());
    await healthy(page);

    // hand 1 from our phone: 11 : 0 with a three and a four, 18
    await page.getByRole("button", {name: "Upiši igru", exact: true}).click();
    await enterHand(page, {side: ours.name, points: "11", zvanja: [3, 4]});
    await expect(handRow(page, 1)).toHaveAccessibleName(/^Igra 1: 18 prema 0,/);

    // our phone opens the next hand; meanwhile the opponents enter one from theirs (their team on their left)
    await page.getByRole("button", {name: "Upiši igru", exact: true}).click();
    const them = await as(b1.username);
    await them.goto(`/blok/partija/${gameId}`);
    await expect(handRow(them, 1)).toHaveAccessibleName(/^Igra 1: 0 prema 18,/);
    // their own board opens the entry on their side (?strana= in the serija's order, their team being side 2)
    await them.getByRole("button", {name: `Upiši igru, bodovi za ${theirs.name}`}).click();
    await expect(them.getByRole("radio", {name: new RegExp(`^${theirs.name}: igra`)})).toHaveAttribute("aria-checked", "true");
    await enterHand(them, {side: theirs.name, points: "11", zvanja: [3]});
    await expect(handRow(them, 2)).toHaveAccessibleName(/^Igra 2: 14 prema 0, ukupno 14 prema 18/);

    // ours, saved from the board without their hand, asks first; Upiši i ovu counts it as a new hand
    await enterHand(page, {side: ours.name, points: "11", zvanja: [4]});
    await expect(page.getByRole("heading", {name: "Je li ovo nova igra?"})).toBeVisible();
    await page.getByRole("button", {name: "Upiši i ovu"}).click();
    await expect(handRow(page, 3)).toHaveAccessibleName(/^Igra 3: 15 prema 0, ukupno 33 prema 14/);
    expect(await db.blokHand.count({where: {game_id: gameId}})).toBe(3);

    // 33 reached 31: Završi partiju, the win screen in our colour, the serija 1 : 0
    await page.getByRole("button", {name: "Završi partiju"}).click();
    await expect(page.getByRole("heading", {name: `Pobjeda, ${ours.name}!`})).toBeAttached();
    await page.getByRole("tab", {name: "Ukupno"}).click();
    await expect(page.getByRole("tabpanel")).toHaveText(new RegExp(`${ours.name}.*33 boda.*1.*${theirs.name}.*14 bodova.*0`));
    const game = await db.blokGame.findUniqueOrThrow({where: {id: gameId}});
    expect([game.winner, game.score1, game.score2]).toEqual([1, 33, 14]);
    await healthy(page);

    // Nova partija of the same serija: Tko igra with this partija's players, Započni igru, the serija at 1 : 0
    await page.getByRole("button", {name: "Nova partija"}).click();
    await expect(page.getByRole("heading", {name: "Tko igra ovu partiju?"})).toBeVisible();
    await expect(page.getByText("Predloženi su igrači iz zadnje partije ove serije.")).toBeVisible();
    await page.getByRole("button", {name: "Započni igru"}).click();
    await expect(page).toHaveURL(new RegExp(`/blok/partija/(?!${gameId}$)\\d+$`));
    await expect(page.getByRole("img", {name: "Pobjede u seriji: 1"})).toBeVisible();
    const games = await db.blokGame.findMany({where: {series_id: game.series_id}, orderBy: {id: "asc"}, include: {players: true}});
    expect(games.map((g) => [g.winner, g.players.length])).toEqual([
      [1, 4],
      [null, 4],
    ]);

    // Povijest: the partija with the serija after it, for both teams
    await page.goto("/blok");
    await page.getByRole("link", {name: "Povijest"}).click();
    await expect(page.getByRole("link", {name: `${ours.name} · ${theirs.name}, 33 : 14, serija 1 : 0`})).toBeVisible();
    await them.goto("/blok/povijest");
    await expect(them.getByRole("link", {name: `${theirs.name} · ${ours.name}, 14 : 33, serija 0 : 1`})).toBeVisible();

    // its public result opens without an account
    const guest = await as("guest");
    const publicId = game.public_id;
    await guest.goto(`/blok/r/${publicId}`);
    await expect(guest.getByRole("heading", {name: `${ours.name} · ${theirs.name}: 33 : 14`})).toBeAttached();
    await healthy(guest);
  } finally {
    await dropTeams(db, PREFIX);
  }
});

test("igrač ekipe dodaje suigrača s računom na stranici ekipe", async ({as, db, world}) => {
  await dropTeams(db, `${PREFIX}Dodaj`);
  const [p1, p2, p3] = blokPlayers(world, 8, 3);
  const team = await blokTeam(db, `${PREFIX}Dodaj`, [p1.id, p2.id]);
  try {
    const page = await as(p1.username);
    await page.goto(`/teams/${team.id}`);
    await page.getByRole("searchbox", {name: "Dodaj igrača u ekipu"}).fill(p3.username);
    await page.getByRole("button", {name: `Dodaj ${p3.name} u ekipu`}).click();
    await expect(page.getByRole("link", {name: new RegExp(p3.name)})).toBeVisible();
    expect(await db.teamPlayer.count({where: {team_id: team.id}})).toBe(3);
  } finally {
    await dropTeams(db, `${PREFIX}Dodaj`);
  }
});

test("igrač bez ekipe kreira ekipu u Bloku: suigrač s računom, zauzeto ime se odbija, a nova ekipa odmah bira protivnika", async ({as, db, world}) => {
  await dropTeams(db, `${PREFIX}Nova`);
  const [me, partner] = blokPlayers(world, 1, 2);
  try {
    const page = await as(me.username);
    await page.goto("/blok/ekipe");
    await expect(page.getByRole("heading", {name: "Još nemaš ekipu"})).toBeVisible();
    await page.getByRole("button", {name: "Kreiraj ekipu"}).click();
    const sheet = page.getByRole("dialog", {name: "Nova ekipa"});
    await sheet.getByRole("searchbox", {name: "Traži suigrača"}).fill(partner.username);
    await sheet.getByRole("listitem").filter({hasText: partner.name}).getByRole("button", {name: "Odaberi"}).click();
    // a name another team has is refused
    await sheet.getByRole("textbox", {name: "Ime ekipe"}).fill(world.teams.player.name);
    await sheet.getByRole("button", {name: "Kreiraj ekipu"}).click();
    await expect(sheet.getByText("Ekipa s tim imenom već postoji.")).toBeVisible();
    await sheet.getByRole("textbox", {name: "Ime ekipe"}).fill(`${PREFIX}Nova`);
    await sheet.getByRole("button", {name: "Kreiraj ekipu"}).click();
    // the new team is the player's side, and the page goes on to the opponent
    await expect(page).toHaveURL(/korak=protivnik&ekipa1=\d+/);
    await expect(page.getByRole("button", {name: `Tvoja ekipa: ${PREFIX}Nova, promijeni`})).toBeVisible();
    const team = await db.team.findFirstOrThrow({where: {team_name: `${PREFIX}Nova`}, include: {teamPlayers: true, leagueTeams: true}});
    expect(team.teamPlayers.map((t) => t.player_id).sort()).toEqual([me.id, partner.id].sort());
    expect(team.leagueTeams).toHaveLength(0);
  } finally {
    await dropTeams(db, `${PREFIX}Nova`);
  }
});
