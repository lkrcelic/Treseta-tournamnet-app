import assert from "node:assert/strict";
import {after, before, test} from "node:test";
import {prisma} from "@/app/_lib/prisma";
import {addBlokHand, editBlokHand, finishBlokGame} from "@/app/_lib/service/blok/games";
import {getMiVi, importMiVi, nextMiVi, nextTeamGame, restartMiVi, startMiVi, startTeamSeries} from "@/app/_lib/service/blok/series";
import {blokHistory, blokLineup, blokTeams, homeSeries, publicGame, publicSeries} from "@/app/_lib/service/blok/reads";
import {gameView} from "@/app/_lib/service/blok/core";
import {adminSayings, decideSaying, MAX_PENDING, sayingOfTheDay, sendSaying, TOO_MANY_PENDING} from "@/app/_lib/service/blok/sayings";
import {createOwnTeam} from "@/app/_lib/service/team/createOwn";
import {HANDS_CHANGED} from "@/app/_lib/validation/validateResult";
import {addHand, finishGame, newMiVi} from "@/app/_lib/blok/device";
import type {BlokHandInput} from "@/app/_lib/blok/rules";

// Trešeta blok's tables (Bela's REDESIGN_PLAN.md package 5, with Treseta's hand and targets): one Mi · Vi a player that Restart starts again, team serije that
// any player of either team plays (and nobody else), one unfinished partija a serija, two phones on one partija,
// Završi partiju, Povijest and the public pages, Izreka dana's approval and turns, a guest's Mi · Vi brought to the
// account, and a player's own team. Run with `npm run test:db` on a throwaway database (npm run test:db:local).

const tag = `bk${Date.now()}`;
const players: {id: number; player_role: string}[] = [];
const teams: number[] = [];

const NONE = {3: 0, 4: 0};
// 11 : 0 and a three for side 1: 14; 0 : 11 for side 2. Three of either reach 31.
const win: BlokHandInput = {gamePoints: [11, 0], zvanja: [{3: 1, 4: 0}, {...NONE}], custom: false, dosta: null};
const lose: BlokHandInput = {gamePoints: [0, 11], zvanja: [{...NONE}, {...NONE}], custom: false, dosta: null};

before(async () => {
  for (let i = 0; i < 8; i++) {
    const p = await prisma.player.create({
      data: {username: `${tag}p${i}`, email: `${tag}p${i}@test.invalid`, password_hash: "x", player_role: "PLAYER", first_name: `Igrač${i}`, last_name: tag},
      select: {id: true, player_role: true},
    });
    players.push(p);
  }
  // A: players 0, 1, 2 · B: 3, 4 · C: 5 alone
  for (const [name, ids] of [
    ["A", [0, 1, 2]],
    ["B", [3, 4]],
    ["C", [5]],
  ] as const) {
    const team = await prisma.team.create({data: {team_name: `${tag} ${name}`, teamPlayers: {create: ids.map((i) => ({player_id: players[i].id}))}}});
    teams.push(team.team_id);
  }
});

after(async () => {
  await prisma.saying.deleteMany({where: {author_id: {in: players.map((p) => p.id)}}});
  await prisma.team.deleteMany({where: {team_name: {startsWith: tag}}});
  await prisma.player.deleteMany({where: {id: {in: players.map((p) => p.id)}}});
  await prisma.$disconnect();
});

const P = (i: number) => players[i];
const lineup = (): [[number, number], [number, number]] => [
  [P(0).id, P(1).id],
  [P(3).id, P(4).id],
];

test("Mi · Vi: one a player, a new one replaces the old, Restart starts the partija again and keeps the tally", async () => {
  await startMiVi(P(6), 31, true);
  const first = (await getMiVi(P(6)))!;
  await addBlokHand(P(6), first.id, win, 0);
  await addBlokHand(P(6), first.id, win, 1);
  await addBlokHand(P(6), first.id, win, 2);
  await finishBlokGame(P(6), first.id);
  await nextMiVi(P(6));
  const second = (await getMiVi(P(6)))!;
  assert.notEqual(second.id, first.id);
  assert.deepEqual(second.series.tally, [1, 0]);
  await addBlokHand(P(6), second.id, lose, null);
  await restartMiVi(P(6));
  const restarted = (await getMiVi(P(6)))!;
  assert.equal(restarted.id, second.id);
  assert.equal(restarted.hands.length, 0);
  assert.deepEqual(restarted.score, [0, 0]);
  assert.deepEqual(restarted.series.tally, [1, 0]);

  // another player's Mi · Vi is not there for them
  await assert.rejects(addBlokHand(P(5), second.id, win, null), /Serija ne postoji/);

  await startMiVi(P(6), 51, false);
  assert.equal(await prisma.blokSeries.count({where: {kind: "MI_VI", owner_id: P(6).id}}), 1);
  const fresh = (await getMiVi(P(6)))!;
  assert.equal(fresh.series.target, 51);
  assert.deepEqual(fresh.series.tally, [0, 0]);
});

test("a team serija: the starter's team on side 1, a lineup of each team's own players, only its players may play", async () => {
  await assert.rejects(
    startTeamSeries(P(3), {team1Id: teams[0], team2Id: teams[1], target: 51, declarations: true, players: lineup()}),
    /samo za ekipu u kojoj igraš/
  );
  await assert.rejects(
    startTeamSeries(P(0), {team1Id: teams[0], team2Id: teams[1], target: 51, declarations: true, players: [[P(0).id, P(3).id], [P(1).id, P(4).id]]}),
    /dva njezina igrača/
  );
  const gameId = await startTeamSeries(P(0), {team1Id: teams[0], team2Id: teams[1], target: 31, declarations: true, players: lineup()});
  // the opponents play it too (answer 23); a player of neither team doesn't
  await addBlokHand(P(4), gameId, lose, 0);
  await assert.rejects(addBlokHand(P(5), gameId, win, null), /nije serija tvoje ekipe/);
  const view = await gameView(gameId, P(3));
  assert.equal(view.series.viewerSide, 2);
  assert.deepEqual(view.score, [0, 11]);
  assert.deepEqual(
    view.players.map((p) => [p.side, p.id]).sort(),
    [
      [1, P(0).id],
      [1, P(1).id],
      [2, P(3).id],
      [2, P(4).id],
    ].sort()
  );
});

test("two phones on one partija: a hand from a scorepad that missed the other phone's hand asks first", async () => {
  const gameId = await startTeamSeries(P(1), {team1Id: teams[0], team2Id: teams[1], target: 51, declarations: true, players: lineup()});
  await addBlokHand(P(1), gameId, win, 0);
  await assert.rejects(addBlokHand(P(3), gameId, lose, 0), (e: Error) => e.message === HANDS_CHANGED);
  // the player said it is a new hand
  await addBlokHand(P(3), gameId, lose, null);
  const g = await prisma.blokGame.findUniqueOrThrow({where: {id: gameId}});
  assert.deepEqual([g.score1, g.score2], [14, 11]);
});

test("two phones saving a hand at the same moment: the partija's lock lets one in, the other is asked first", async () => {
  const gameId = await startTeamSeries(P(1), {team1Id: teams[0], team2Id: teams[1], target: 51, declarations: true, players: lineup()});
  // no hand yet: not an unfinished partija on Blok's home (answer 43), for either team
  const seriesId = (await prisma.blokGame.findUniqueOrThrow({where: {id: gameId}})).series_id;
  assert.equal((await homeSeries(P(0))).find((r) => r.id === seriesId)?.open, null);
  for (let round = 0; round < 5; round++) {
    const before = await prisma.blokHand.count({where: {game_id: gameId}});
    // small hands (7 : 4, 4 : 7), so five of them never end the partija to 51
    const small = (side: 1 | 2): BlokHandInput => ({gamePoints: side === 1 ? [7, 4] : [4, 7], zvanja: [{...NONE}, {...NONE}], custom: false, dosta: null});
    const both = await Promise.allSettled([addBlokHand(P(1), gameId, small(1), before), addBlokHand(P(3), gameId, small(2), before)]);
    assert.equal(both.filter((r) => r.status === "fulfilled").length, 1, `round ${round}`);
    const refused = both.find((r) => r.status === "rejected") as PromiseRejectedResult;
    assert.equal((refused.reason as Error).message, HANDS_CHANGED);
    assert.equal(await prisma.blokHand.count({where: {game_id: gameId}}), before + 1);
  }
  // with hands it is the unfinished partija on both teams' home
  assert.equal((await homeSeries(P(0))).find((r) => r.id === seriesId)?.open?.hands, 5);
  assert.equal((await homeSeries(P(4))).find((r) => r.id === seriesId)?.open?.gameId, gameId);
});

test("Završi partiju waits for the target, takes the score's winner, and a second press finds it finished", async () => {
  const gameId = await startTeamSeries(P(0), {team1Id: teams[0], team2Id: teams[1], target: 31, declarations: true, players: lineup()});
  await addBlokHand(P(0), gameId, win, null);
  await addBlokHand(P(0), gameId, win, null);
  await assert.rejects(finishBlokGame(P(0), gameId), /još nije gotova/);
  await addBlokHand(P(0), gameId, win, null);
  // nothing more is entered once a side reached the target; a hand is still corrected
  await assert.rejects(addBlokHand(P(0), gameId, win, null), /Partija je gotova/);
  const hand = await prisma.blokHand.findFirstOrThrow({where: {game_id: gameId}, orderBy: {id: "asc"}});
  await editBlokHand(P(3), hand.id, {...win, zvanja: [{3: 1, 4: 1}, {...NONE}]});
  assert.deepEqual(await finishBlokGame(P(3), gameId), {winner: 1});
  assert.deepEqual(await finishBlokGame(P(0), gameId), {winner: 1});
  await assert.rejects(addBlokHand(P(0), gameId, win, null), /već završena/);
  const g = await prisma.blokGame.findUniqueOrThrow({where: {id: gameId}});
  assert.deepEqual([g.score1, g.winner], [18 + 14 + 14, 1]);
});

test("a serija has one unfinished partija: Nova partija goes on with it, and after the end makes the next", async () => {
  const gameId = await startTeamSeries(P(2), {team1Id: teams[0], team2Id: teams[1], target: 31, declarations: true, players: [[P(2).id, P(0).id], [P(4).id, P(3).id]]});
  const series = (await prisma.blokGame.findUniqueOrThrow({where: {id: gameId}})).series_id;
  assert.equal(await nextTeamGame(P(3), series, lineup()), gameId);
  // the lineup suggested for the next partija is this one's
  const suggested = await blokLineup(P(0), {seriesId: series});
  const sorted = (ids: number[]) => [...ids].sort((a, b) => a - b);
  assert.deepEqual(sorted(suggested.suggested[0]), sorted([P(2).id, P(0).id]));
  assert.deepEqual(sorted(suggested.suggested[1]), sorted([P(4).id, P(3).id]));
  await addBlokHand(P(0), gameId, lose, null);
  await addBlokHand(P(0), gameId, lose, null);
  await addBlokHand(P(0), gameId, lose, null);
  await finishBlokGame(P(0), gameId);
  const next = await nextTeamGame(P(3), series, lineup());
  assert.notEqual(next, gameId);
  await assert.rejects(prisma.blokGame.create({data: {series_id: series, public_id: `${tag}dup`}}), /Unique constraint/);
});

test("home, the teams to pick, Povijest and the public pages read the serije of the viewer's teams", async () => {
  const rows = await homeSeries(P(0));
  const teamRows = rows.filter((r) => r.kind === "TEAMS");
  assert.ok(teamRows.length >= 4);
  assert.ok(teamRows.every((r) => r.viewerSide === 1 && r.sides[0].name === `${tag} A`));
  assert.equal(rows.filter((r) => r.kind === "MI_VI").length, 0);
  // the opponents see the same serije with their own side
  assert.ok((await homeSeries(P(4))).filter((r) => r.kind === "TEAMS").every((r) => r.viewerSide === 2));

  const picker = await blokTeams(P(0));
  assert.deepEqual(picker.mine.map((t) => t.id), [teams[0]]);
  // C has one player: it can't play a partija, so it isn't offered
  assert.ok(!picker.others.some((t) => t.id === teams[2]));
  const pair = picker.pairs.find((p) => p.a === teams[0] && p.b === teams[1]);
  assert.deepEqual(pair?.wins, [1, 1]);

  const history = await blokHistory(P(3));
  assert.equal(history.length, 2);
  assert.ok(history.every((h) => h.viewerSide === 2 && h.first));
  const game = await publicGame(history[0].publicId);
  assert.equal(game.kind, "game");
  assert.deepEqual(game.sides.map((s) => s.name), [`${tag} A`, `${tag} B`]);
  const series = await prisma.blokSeries.findUniqueOrThrow({where: {id: history[0].seriesId}});
  const total = await publicSeries(series.public_id);
  assert.equal(total.tally[0] + total.tally[1], 1);
  await assert.rejects(publicGame("nema-takve"), /Partija ne postoji/);
});

test("a finished partija's win screen counts the serija as it stood after it, and Blok's row opens the last finished partija", async () => {
  // a serija of its own to 31: A wins the first partija 42 : 0 (three hands of 11 with a three), B the second 0 : 33, the third is started and left without a hand
  const first = await startTeamSeries(P(0), {team1Id: teams[0], team2Id: teams[1], target: 31, declarations: true, players: lineup()});
  const seriesId = (await prisma.blokGame.findUniqueOrThrow({where: {id: first}})).series_id;
  for (let i = 0; i < 3; i++) await addBlokHand(P(0), first, win, null);
  await finishBlokGame(P(0), first);
  const second = await nextTeamGame(P(3), seriesId, lineup());
  for (let i = 0; i < 3; i++) await addBlokHand(P(3), second, lose, null);
  await finishBlokGame(P(3), second);
  const third = await nextTeamGame(P(0), seriesId, lineup());

  // the first partija's screen (as from Povijest): the serija 1 : 0 after it, not today's 1 : 1
  const old = await gameView(first, P(0));
  assert.deepEqual([old.winner, old.score, old.series.tally, old.series.points, old.series.games], [1, [42, 0], [1, 0], [42, 0], 1]);
  assert.deepEqual(old.series.stats[0].zvanja, 9);
  assert.equal((await gameView(first, P(3))).series.viewerSide, 2);
  const last = await gameView(second, P(0));
  assert.deepEqual([last.winner, last.series.tally, last.series.points], [2, [1, 1], [42, 33]]);
  // the partija being played counts every finished one, but leaves the serija's stats to the win screen: the
  // scorepad re-reads it every 15 s and never shows them, so no earlier partija's hands are read for it (issue 148)
  const playing3 = await gameView(third, P(4));
  assert.deepEqual([playing3.series.tally, playing3.series.points, playing3.series.games], [[1, 1], [42, 33], 2]);
  assert.deepEqual([playing3.series.stats[0].zvanja, playing3.series.stats[1].zvanja], [0, 0]);

  // the row: no hand in the third partija, so it opens the second's win screen
  const row = (await homeSeries(P(4))).find((r) => r.id === seriesId)!;
  assert.deepEqual([row.open, row.lastGameId], [null, second]);
  await addBlokHand(P(4), third, lose, null);
  const playing = (await homeSeries(P(4))).find((r) => r.id === seriesId)!;
  assert.deepEqual([playing.open?.gameId, playing.lastGameId], [third, second]);

  // Mi · Vi: its last finished partija, also once Nova partija has started the next
  await startMiVi(P(7), 31, true);
  assert.equal(await getMiVi(P(7), "result"), null);
  assert.equal((await homeSeries(P(7)))[0].lastGameId, null);
  const miVi = (await getMiVi(P(7)))!.id;
  for (let i = 0; i < 3; i++) await addBlokHand(P(7), miVi, win, null);
  await finishBlokGame(P(7), miVi);
  await nextMiVi(P(7));
  const next = (await getMiVi(P(7)))!.id;
  assert.notEqual(next, miVi);
  // Nova partija again (from the win screen Blok's row opens) goes on with that empty partija, not a third
  await nextMiVi(P(7));
  assert.equal((await getMiVi(P(7)))!.id, next);
  assert.equal(await prisma.blokGame.count({where: {series: {kind: "MI_VI", owner_id: P(7).id}}}), 2);
  const result = (await getMiVi(P(7), "result"))!;
  assert.deepEqual([result.id, result.winner, result.score, result.series.tally], [miVi, 1, [42, 0], [1, 0]]);
  const miViRow = (await homeSeries(P(7)))[0];
  assert.deepEqual([miViRow.kind, miViRow.open, miViRow.lastGameId], ["MI_VI", null, miVi]);
});

test("Izreka dana: five waiting at most per player; the approved ones take turns a day in approval order, @username only if kept and the author still there", async () => {
  for (let i = 0; i < MAX_PENDING; i++) await sendSaying(P(5), {text: `${tag} izreka ${i}`, suit: "KOPE", showUsername: i % 2 === 0});
  await assert.rejects(sendSaying(P(5), {text: `${tag} još jedna`, suit: "SPADE", showUsername: true}), (e: Error) => e.message === TOO_MANY_PENDING);
  await sendSaying(P(7), {text: `${tag} izreka obrisanog`, suit: "BATE", showUsername: true});
  // 80 characters at most (Bela's DECISIONS 144)
  await assert.rejects(sendSaying(P(7), {text: "x".repeat(81), suit: "SPADE", showUsername: true}), /najviše 80 znakova/);
  const mine = (await adminSayings()).filter((s) => s.text.startsWith(tag));
  assert.ok(mine.every((s) => s.status === "PENDING"));
  const idOf = (text: string) => mine.find((s) => s.text === `${tag} ${text}`)!.id;
  const admin = {id: P(6).id, player_role: "ADMIN"};
  // approved in the order 2, 1, the deleted author's (0 rejected), a second apart: the last three of every approved
  await decideSaying(admin, idOf("izreka 0"), "REJECTED");
  const order = ["izreka 2", "izreka 1", "izreka obrisanog"];
  const at = Date.now() + 60_000;
  for (let i = 0; i < order.length; i++) {
    await decideSaying(admin, idOf(order[i]), "APPROVED");
    await prisma.saying.update({where: {id: idOf(order[i])}, data: {decided_at: new Date(at + i * 1000)}});
  }
  // the deleted author keeps no name on Blok
  await prisma.player.update({where: {id: P(7).id}, data: {deleted_at: new Date(), active: false}});

  // day after day the saying of the day goes through the approved ones: ours come one after another, then it starts again
  const count = await prisma.saying.count({where: {status: "APPROVED"}});
  const days = Array.from({length: count + 3}, (_, d) => new Date(Date.UTC(2026, 11, 1, 12) + d * 86_400_000));
  const shown = [];
  for (const day of days) shown.push((await sayingOfTheDay(day))!);
  const first = shown.findIndex((x) => x.text === `${tag} izreka 2`);
  assert.ok(first >= 0 && first + 2 < shown.length, "izreka 2 is shown within the first round of days");
  assert.deepEqual(
    shown.slice(first, first + 3).map((x) => [x.text, x.username]),
    [
      [`${tag} izreka 2`, `${tag}p5`],
      [`${tag} izreka 1`, null],
      [`${tag} izreka obrisanog`, null],
    ]
  );
  // after every approved saying has had its day, izreka 2 comes again
  const again = await sayingOfTheDay(new Date(days[first].getTime() + count * 86_400_000));
  assert.equal(again?.text, `${tag} izreka 2`);
  // a decided saying frees a place: four wait now, so one more goes in
  await sendSaying(P(5), {text: `${tag} još jedna`, suit: "SPADE", showUsername: true});
});

test("a guest's Mi · Vi brought to the account is checked and replaces the account's", async () => {
  // the account's own Mi · Vi first, with a hand
  await startMiVi(P(5), 51, true);
  await addBlokHand(P(5), (await getMiVi(P(5)))!.id, lose, null);
  let device = newMiVi(31, true, new Date("2026-11-29T18:00:00Z"));
  device = addHand(device, win);
  device = addHand(device, win);
  device = addHand(device, win);
  device = finishGame(device);
  await importMiVi(P(5), JSON.parse(JSON.stringify(device)));
  assert.equal(await prisma.blokSeries.count({where: {kind: "MI_VI", owner_id: P(5).id}}), 1);
  const view = (await getMiVi(P(5)))!;
  assert.equal(view.series.target, 31);
  assert.deepEqual(view.series.tally, [1, 0]);
  assert.equal(view.winner, 1);
  assert.equal(await prisma.blokHand.count({where: {game: {series: {kind: "MI_VI", owner_id: P(5).id}}}}), 3);
  await assert.rejects(importMiVi(P(5), {...device, target: 900}), /nije moguće spremiti/);
});

test("nobody outside a serija reads or changes it: another's Mi · Vi isn't there, another team's serija is refused", async () => {
  const gameId = await startTeamSeries(P(0), {team1Id: teams[0], team2Id: teams[1], target: 51, declarations: true, players: lineup()});
  await addBlokHand(P(0), gameId, win, null);
  const hand = await prisma.blokHand.findFirstOrThrow({where: {game_id: gameId}});
  const series = (await prisma.blokGame.findUniqueOrThrow({where: {id: gameId}})).series_id;
  const outsider = P(5);
  const refused = /nije serija tvoje ekipe/;
  await assert.rejects(gameView(gameId, outsider), refused);
  await assert.rejects(editBlokHand(outsider, hand.id, lose), refused);
  await assert.rejects(finishBlokGame(outsider, gameId), refused);
  await assert.rejects(nextTeamGame(outsider, series, lineup()), refused);
  await assert.rejects(blokLineup(outsider, {seriesId: series}), refused);
  // a new serija's Tko igra only from a team the player is in
  await assert.rejects(blokLineup(outsider, {team1Id: teams[0], team2Id: teams[1]}), /samo za ekipu u kojoj igraš/);
  // another player's Mi · Vi is not there for them
  await startMiVi(P(6), 31, true);
  const miVi = (await getMiVi(P(6)))!;
  await assert.rejects(gameView(miVi.id, outsider), /Serija ne postoji/);
  await assert.rejects(finishBlokGame(outsider, miVi.id), /Serija ne postoji/);
  // nothing changed
  const after = await prisma.blokHand.findUniqueOrThrow({where: {id: hand.id}});
  assert.deepEqual([after.total_points1, after.total_points2], [14, 0]);
});

test("the tables refuse what the rules don't allow: two Mi · Vi of a player, a serija of one team, a target of 900, a winner of an unfinished partija, an approved saying without its time", async () => {
  const existing = await prisma.blokSeries.findFirstOrThrow({where: {kind: "MI_VI", owner_id: P(6).id}});
  await assert.rejects(prisma.blokSeries.create({data: {kind: "MI_VI", owner_id: P(6).id, target: 41, declarations: true, public_id: `${tag}mv2`}}), /Unique constraint/);
  await assert.rejects(prisma.blokSeries.create({data: {kind: "TEAMS", team1_id: teams[0], team2_id: teams[0], target: 41, declarations: true, public_id: `${tag}t1`}}), /BlokSeries_sides_check/);
  await assert.rejects(prisma.blokSeries.create({data: {kind: "MI_VI", owner_id: P(4).id, team1_id: teams[0], target: 41, declarations: true, public_id: `${tag}t2`}}), /BlokSeries_sides_check/);
  await assert.rejects(prisma.blokSeries.create({data: {kind: "MI_VI", owner_id: P(4).id, target: 900, declarations: true, public_id: `${tag}t3`}}), /BlokSeries_target_check/);
  await assert.rejects(prisma.blokGame.create({data: {series_id: existing.id, public_id: `${tag}g1`, winner: 1, finished_at: null}}), /BlokGame_winner_check|BlokGame_one_open/);
  const open = await prisma.blokGame.findFirstOrThrow({where: {series_id: existing.id, finished_at: null}});
  await assert.rejects(prisma.blokGame.update({where: {id: open.id}, data: {winner: 1}}), /BlokGame_winner_check/);
  await assert.rejects(prisma.saying.create({data: {text: `${tag} bez vremena`, suit: "SPADE", author_id: P(4).id, status: "APPROVED"}}), /Saying_decided_check/);
});

test("a player's own team: them and a partner with an account, in no league; it can then play in Blok", async () => {
  await assert.rejects(createOwnTeam(P(5), `${tag} D`, P(5).id), /Odaberi suigrača/);
  await assert.rejects(createOwnTeam(P(5), `${tag} A`, P(6).id), /zauzeto|postoji/i);
  const team = await createOwnTeam(P(5), `${tag} D`, P(6).id);
  assert.equal(await prisma.leagueTeam.count({where: {team_id: team.team_id}}), 0);
  assert.equal(await prisma.teamPlayer.count({where: {team_id: team.team_id}}), 2);
  assert.ok((await blokTeams(P(0))).others.some((t) => t.id === team.team_id));
});

// Treseta's own: "s ovim dosta" and the raised target on the server, as at a league table (BELA_SYNC.md · Game rules),
// and the hand's table checks
test("\"s ovim dosta\" stands only with the custom hand that reaches the target, and wins the partija with fewer points", async () => {
  const gameId = await startTeamSeries(P(0), {team1Id: teams[0], team2Id: teams[1], target: 41, declarations: true, players: lineup()});
  // 14 : 33
  await addBlokHand(P(0), gameId, win, null);
  for (let i = 0; i < 3; i++) await addBlokHand(P(3), gameId, lose, null);
  const custom = (points: [number, number], dosta: 1 | 2 | null): BlokHandInput => ({gamePoints: points, zvanja: [{...NONE}, {...NONE}], custom: true, dosta});
  await assert.rejects(addBlokHand(P(0), gameId, custom([10, 0], 1), null), /mora s tom igrom doći do 41/);
  // "s ovim dosta" goes with a custom hand only
  await assert.rejects(addBlokHand(P(0), gameId, {...win, dosta: 1}, null), /ručnoj igri/);
  // 41 : 43 with side 1's call: side 1 wins with fewer points
  await addBlokHand(P(3), gameId, custom([27, 10], 1), null);
  assert.deepEqual(await finishBlokGame(P(4), gameId), {winner: 1});
  const g = await prisma.blokGame.findUniqueOrThrow({where: {id: gameId}});
  assert.deepEqual([g.score1, g.score2, g.winner], [41, 43, 1]);
  const called = await prisma.blokHand.findFirstOrThrow({where: {game_id: gameId}, orderBy: {id: "desc"}});
  assert.deepEqual([called.custom, called.dosta_side, called.team1_zvanja3], [true, 1, 0]);
});

test("level at the target, a partija plays on to 10 more; a correction that takes a call's target away is refused", async () => {
  const gameId = await startTeamSeries(P(1), {team1Id: teams[0], team2Id: teams[1], target: 31, declarations: true, players: lineup()});
  const custom = (points: [number, number], dosta: 1 | 2 | null): BlokHandInput => ({gamePoints: points, zvanja: [{...NONE}, {...NONE}], custom: true, dosta});
  await addBlokHand(P(1), gameId, custom([35, 35], null), null);
  // 38 : 36 would win at 31: the target is 41 now, so nobody has won
  await addBlokHand(P(1), gameId, custom([3, 1], null), null);
  await assert.rejects(finishBlokGame(P(1), gameId), /još nije gotova/);
  assert.equal((await gameView(gameId, P(1))).winner, null);
  // Vi call "s ovim dosta" at 42 (40 : 42)
  await addBlokHand(P(4), gameId, custom([2, 6], 2), null);
  const first = await prisma.blokHand.findFirstOrThrow({where: {game_id: gameId}, orderBy: {id: "asc"}});
  // 35 : 20 first would leave Vi's call at 27: refused, and nothing changes
  await assert.rejects(editBlokHand(P(1), first.id, custom([35, 20], null)), /mora s tom igrom doći do/);
  assert.deepEqual(await finishBlokGame(P(4), gameId), {winner: 2});
  const g = await prisma.blokGame.findUniqueOrThrow({where: {id: gameId}});
  assert.deepEqual([g.score1, g.score2], [40, 42]);
  // a finished partija isn't corrected
  await assert.rejects(editBlokHand(P(1), first.id, custom([30, 30], null)), /već završena/);
});

// Treseta: a serija's Kraj partije (the user 20.12., as a tournament's "na prolaz": BELA_SYNC.md · Game rules)
test("a serija \"na prolaz\" keeps its Kraj partije: level at the target plays one more hand, the side with more points wins, a custom hand is refused, also as a correction", async () => {
  const gameId = await startTeamSeries(P(1), {team1Id: teams[0], team2Id: teams[1], target: 31, declarations: true, matchEnd: "NA_PROLAZ", players: lineup()});
  const series = await prisma.blokSeries.findFirstOrThrow({where: {games: {some: {id: gameId}}}, select: {match_end: true}});
  assert.equal(series.match_end, "NA_PROLAZ");
  assert.equal((await gameView(gameId, P(1))).series.matchEnd, "NA_PROLAZ");
  const split = (a: number): BlokHandInput => ({gamePoints: [a, 11 - a], zvanja: [{...NONE}, {...NONE}], custom: false, dosta: null});
  for (const h of [split(11), split(0), split(11), split(0), split(6), split(5)]) await addBlokHand(P(1), gameId, h, null);
  // 33 : 33 past 31: nobody has won, and the target stays 31
  await assert.rejects(finishBlokGame(P(1), gameId), /još nije gotova/);
  const custom: BlokHandInput = {gamePoints: [20, 9], zvanja: [{...NONE}, {...NONE}], custom: true, dosta: null};
  await assert.rejects(addBlokHand(P(4), gameId, custom, null), /Na prolaz nema ručnog unosa/);
  // a correction to a custom hand too, and nothing changes
  const first = await prisma.blokHand.findFirstOrThrow({where: {game_id: gameId}, orderBy: {id: "asc"}});
  await assert.rejects(editBlokHand(P(1), first.id, custom), /Na prolaz nema ručnog unosa/);
  assert.equal((await prisma.blokHand.findUniqueOrThrow({where: {id: first.id}})).custom, false);
  // 39 : 38 wins na prolaz ("s ovim dosta" would play on to 41)
  await addBlokHand(P(4), gameId, split(6), null);
  assert.deepEqual(await finishBlokGame(P(4), gameId), {winner: 1});

  // Mi · Vi: chosen on Nova serija, "s ovim dosta" when left out, and a guest's brought along
  await startMiVi(P(7), 41, true, 1, "NA_PROLAZ");
  assert.equal((await getMiVi(P(7)))!.series.matchEnd, "NA_PROLAZ");
  await startMiVi(P(7), 41, true);
  assert.equal((await getMiVi(P(7)))!.series.matchEnd, "S_OVIM_DOSTA");
  await importMiVi(P(7), JSON.parse(JSON.stringify(newMiVi(51, false, new Date(), -1, Math.random, "NA_PROLAZ"))));
  assert.equal((await getMiVi(P(7)))!.series.matchEnd, "NA_PROLAZ");
});

test("the hand's table refuses what Treseta's rules don't: 11 points unless custom, \"s ovim dosta\" off a custom hand, zvanja on a custom hand", async () => {
  const gameId = await startTeamSeries(P(0), {team1Id: teams[0], team2Id: teams[1], target: 51, declarations: true, players: lineup()});
  const row = {game_id: gameId, game_points1: 7, game_points2: 4, total_points1: 7, total_points2: 4};
  await assert.rejects(prisma.blokHand.create({data: {...row, game_points2: 5}}), /BlokHand_points_check/);
  await assert.rejects(prisma.blokHand.create({data: {...row, custom: true, game_points1: 100}}), /BlokHand_points_check/);
  await assert.rejects(prisma.blokHand.create({data: {...row, dosta_side: 1}}), /BlokHand_dosta_check/);
  await assert.rejects(prisma.blokHand.create({data: {...row, custom: true, dosta_side: 3}}), /BlokHand_dosta_check/);
  await assert.rejects(prisma.blokHand.create({data: {...row, custom: true, team1_zvanja3: 1}}), /BlokHand_zvanja_check/);
  await prisma.blokHand.create({data: {...row, custom: true, game_points1: 20, dosta_side: 2}});
});

test("deleting a team takes its serije, partije and hands with it", async () => {
  const series = await prisma.blokSeries.findMany({where: {team2_id: teams[1]}, select: {id: true}});
  assert.ok(series.length > 0);
  await prisma.team.delete({where: {team_id: teams[1]}});
  assert.equal(await prisma.blokSeries.count({where: {id: {in: series.map((s) => s.id)}}}), 0);
  assert.equal(await prisma.blokGame.count({where: {series_id: {in: series.map((s) => s.id)}}}), 0);
});
