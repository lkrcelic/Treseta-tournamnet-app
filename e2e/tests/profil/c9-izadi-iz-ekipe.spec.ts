// C9 · Izađi iz ekipe (#119): a teammate can put any player in their team, so the player must be able to take
// themselves out again, without an admin. On their team's page (phone) Izađi iz ekipe asks first, then the player is no
// longer in the team; a player still can't take a teammate out (that stays the admin's, team.edit).
// The test makes its own team of two new players (the seeded player's password) and deletes them afterwards, so the
// seeded world and --repeat-each are untouched.
import {expect, test} from "../../helpers/fixtures";
import type {Db} from "../../helpers/db";

type Piece = {teamId: number; teamName: string; leaver: {id: number; username: string}; mate: {id: number; username: string}};

async function makeTeam(db: Db, passwordHash: string): Promise<Piece> {
  const tag = `izlaz${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
  const player = (n: number) =>
    db.player.create({
      data: {
        username: `${tag}_${n}`,
        email: `${tag}_${n}@e2e.test`,
        password_hash: passwordHash,
        player_role: "PLAYER",
        first_name: n === 1 ? "Ivo" : "Ante",
        last_name: `Izlazić ${tag}`,
        birth_date: new Date("1990-01-01"),
        smoker_answered: true,
      },
      select: {id: true, username: true},
    });
  const leaver = await player(1);
  const mate = await player(2);
  const team = await db.team.create({
    data: {team_name: `Izlaz ${tag}`, founder_id1: leaver.id, founder_id2: mate.id, teamPlayers: {create: [{player_id: leaver.id}, {player_id: mate.id}]}},
  });
  return {teamId: team.team_id, teamName: team.team_name, leaver, mate};
}

async function removeTeam(db: Db, piece: Piece) {
  await db.team.deleteMany({where: {team_id: piece.teamId}});
  await db.player.deleteMany({where: {id: {in: [piece.leaver.id, piece.mate.id]}}});
}

test("Izađi iz ekipe: igrač sam izlazi iz svoje ekipe (prvo pita), a suigrača iz nje ne može maknuti", async ({as, api, db, world, healthy}) => {
  const seeded = await db.player.findUniqueOrThrow({where: {id: world.accounts.player.id}, select: {password_hash: true}});
  const piece = await makeTeam(db, seeded.password_hash);
  try {
    // a player can't take their teammate out: that is still the admin's
    const leaverApi = await api(piece.leaver.username);
    const other = await leaverApi.delete(`/api/teams/${piece.teamId}/players/${piece.mate.id}`);
    expect(other.status()).toBe(403);
    expect(await db.teamPlayer.count({where: {team_id: piece.teamId}})).toBe(2);

    // the team is in the player's Moje ekipe before
    const page = await as(piece.leaver.username);
    await page.goto("/profile");
    const moje = page.getByRole("region", {name: "Moje ekipe"});
    await expect(moje.getByRole("article", {name: piece.teamName})).toBeVisible();

    await page.goto(`/teams/${piece.teamId}`);
    await expect(page.getByRole("heading", {name: piece.teamName, level: 1})).toBeVisible();
    const leave = page.getByRole("button", {name: "Izađi iz ekipe"});

    // it asks first; Odustani leaves the player in the team
    await leave.click();
    const sheet = page.getByRole("dialog", {name: "Izaći iz ekipe?"});
    await expect(sheet).toBeVisible();
    await sheet.getByRole("button", {name: "Odustani"}).click();
    await expect(sheet).toBeHidden();
    expect(await db.teamPlayer.count({where: {team_id: piece.teamId, player_id: piece.leaver.id}})).toBe(1);

    // confirmed: the player is out of the team, the page shows only the teammate and no Izađi iz ekipe any more
    await leave.click();
    await sheet.getByRole("button", {name: "Izađi iz ekipe"}).click();
    await expect(sheet).toBeHidden();
    const players = page.getByRole("region", {name: "Igrači"});
    await expect(players.getByRole("link", {name: new RegExp(`@${piece.mate.username}`)})).toBeVisible();
    await expect(players.getByRole("link", {name: new RegExp(`@${piece.leaver.username}`)})).toHaveCount(0);
    await expect(page.getByRole("button", {name: "Izađi iz ekipe"})).toHaveCount(0);
    expect(await db.teamPlayer.findMany({where: {team_id: piece.teamId}, select: {player_id: true}})).toEqual([{player_id: piece.mate.id}]);
    await healthy(page);

    // and out of Moje ekipe on the profile
    await page.goto("/profile");
    await expect(moje.getByText("Još nisi član nijedne ekipe.")).toBeVisible();
    await expect(moje.getByRole("article", {name: piece.teamName})).toHaveCount(0);
  } finally {
    await removeTeam(db, piece);
  }
});
