import {prisma} from "@/app/_lib/prisma";
import {type BlokTarget, DEFAULT_MATCH_END, type MatchEnd, type Pair} from "@/app/_lib/blok/rules";
import {type DeviceMiVi, GAME_FINISHED, parseDeviceMiVi} from "@/app/_lib/blok/device";
import {InvalidResultError} from "@/app/_lib/validation/validateResult";
import {NotFoundError} from "@/app/_lib/service/admin/tables";
import {ForbiddenError} from "@/app/_lib/auth/forbidden";
import {BYE_TEAM_ID} from "@/app/_lib/bye";
import type {Viewer} from "@/app/_lib/players/privacy";
import type {BlokGameView} from "@/app/_interfaces/blok";
import {assertMayPlay, buildGameView, GAME_SELECT, handData, newGameDealer, newPublicId, SERIES_NOT_FOUND, SERIES_SELECT, serverRandom, type Tx} from "./core";
import {type DealDir, DEFAULT_DEAL_DIR, isDealDir, isSeat, randomSeat} from "@/app/_lib/blok/dealer";
import {scoreHand} from "@/app/_lib/blok/rules";

// Starting a serija and its partije: Mi · Vi (one a player, answer 36) and a serija of two teams (any number of them
// for a pair, answer 34), with Tko igra ovu partiju? for each team partija.

export const NOT_YOUR_TEAM = "Možeš igrati samo za ekipu u kojoj igraš.";
export const SAME_TEAM = "Odaberi drugu ekipu za protivnika.";
export const TEAM_NOT_FOUND = "Ekipa ne postoji.";
export const LINEUP_ERROR = "Za svaku ekipu odaberi dva njezina igrača.";
export const NO_MI_VI = "Još nemaš Mi · Vi.";

// ---------- Mi · Vi ----------

const miViOf = (viewer: Viewer, tx: Tx | typeof prisma = prisma) =>
  tx.blokSeries.findFirst({where: {kind: "MI_VI", owner_id: viewer.id}, select: {...SERIES_SELECT, games: {select: GAME_SELECT, orderBy: {id: "desc"}, take: 1}}});

// The viewer's Mi · Vi and its partija on the scorepad (the open one, or the last finished one: its win screen); null
// without one. "result": its last finished partija for the win screen Blok's row opens (DECISIONS 125), null while
// none is finished.
export async function getMiVi(viewer: Viewer, which: "current" | "result" = "current"): Promise<BlokGameView | null> {
  const series =
    which === "current"
      ? await miViOf(viewer)
      : await prisma.blokSeries.findFirst({
          where: {kind: "MI_VI", owner_id: viewer.id},
          select: {...SERIES_SELECT, games: {where: {winner: {not: null}}, select: GAME_SELECT, orderBy: [{finished_at: "desc"}, {id: "desc"}], take: 1}},
        });
  const game = series?.games[0];
  if (!series || !game) return null;
  return buildGameView(game, series, viewer);
}

// Mi · Vi from Nova partija: a new serija from 0 : 0 with an empty partija, replacing the viewer's old Mi · Vi
// (Tko miješa: the direction chosen there, and a random first dealer; Treseta: its Kraj partije)
export async function startMiVi(
  viewer: Viewer,
  target: BlokTarget,
  declarations: boolean,
  dealDir: DealDir = DEFAULT_DEAL_DIR,
  matchEnd: MatchEnd = DEFAULT_MATCH_END
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.blokSeries.deleteMany({where: {kind: "MI_VI", owner_id: viewer.id}});
    await tx.blokSeries.create({
      data: {
        kind: "MI_VI",
        owner_id: viewer.id,
        created_by: viewer.id,
        target,
        declarations,
        match_end: matchEnd,
        deal_dir: dealDir,
        public_id: newPublicId(),
        games: {create: {public_id: newPublicId(), dealer: randomSeat(serverRandom)}},
      },
    });
  });
}

async function openMiViGame(tx: Tx, viewer: Viewer) {
  const series = await tx.blokSeries.findFirst({where: {kind: "MI_VI", owner_id: viewer.id}, select: {id: true}});
  if (!series) throw new NotFoundError(NO_MI_VI);
  const open = await tx.blokGame.findFirst({where: {series_id: series.id, finished_at: null}, select: {id: true}});
  return {seriesId: series.id, openId: open?.id ?? null};
}

// Restart on Mi · Vi's scorepad (note d1): the partija from 0 : 0 again, without asking; the tally stays
export async function restartMiVi(viewer: Viewer): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const {openId} = await openMiViGame(tx, viewer);
    if (openId == null) throw new InvalidResultError(GAME_FINISHED);
    await tx.$queryRaw`SELECT id FROM "BlokGame" WHERE id = ${openId} FOR UPDATE`;
    // Tko miješa: the partija's first hand is dealt again by the one who dealt it
    const first = await tx.blokHand.findFirst({where: {game_id: openId}, orderBy: {id: "asc"}, select: {dealer: true}});
    await tx.blokHand.deleteMany({where: {game_id: openId}});
    await tx.blokGame.update({where: {id: openId}, data: {score1: 0, score2: 0, played_at: new Date(), ...(isSeat(first?.dealer) ? {dealer: first.dealer} : {})}});
  });
}

// Nova partija on Mi · Vi's win screen: the next partija of the same serija (the open one if there is one)
export async function nextMiVi(viewer: Viewer): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const {seriesId, openId} = await openMiViGame(tx, viewer);
    if (openId != null) return;
    const series = await tx.blokSeries.findUniqueOrThrow({where: {id: seriesId}, select: {deal_dir: true}});
    const dealer = await newGameDealer(tx, seriesId, isDealDir(series.deal_dir) ? series.deal_dir : DEFAULT_DEAL_DIR);
    await tx.blokGame.create({data: {series_id: seriesId, public_id: newPublicId(), dealer}});
  });
}

// A guest's Mi · Vi brought to the account after logging in (answer 42): checked again hand by hand, it replaces the
// account's Mi · Vi
export async function importMiVi(viewer: Viewer, raw: unknown): Promise<void> {
  const device: DeviceMiVi | null = parseDeviceMiVi(raw);
  if (!device) throw new InvalidResultError("Mi · Vi s ovog mobitela nije moguće spremiti.");
  await prisma.$transaction(async (tx) => {
    await tx.blokSeries.deleteMany({where: {kind: "MI_VI", owner_id: viewer.id}});
    const series = await tx.blokSeries.create({
      data: {
        kind: "MI_VI",
        owner_id: viewer.id,
        created_by: viewer.id,
        target: device.target,
        declarations: device.declarations,
        match_end: device.matchEnd,
        deal_dir: device.dealDir,
        public_id: newPublicId(),
        created_at: new Date(device.createdAt),
      },
      select: {id: true},
    });
    for (const g of device.games) {
      const score = g.hands.reduce<Pair<number>>((s, h) => [s[0] + h.totals[0], s[1] + h.totals[1]], [0, 0]);
      await tx.blokGame.create({
        data: {
          series_id: series.id,
          public_id: newPublicId(),
          score1: score[0],
          score2: score[1],
          winner: g.winner,
          finished_at: g.finishedAt ? new Date(g.finishedAt) : null,
          created_at: new Date(g.startedAt),
          played_at: new Date(g.playedAt),
          dealer: g.dealer,
          hands: {create: g.hands.map((h, i) => ({...handData(scoreHand(h)), dealer: g.dealers[i] ?? null}))},
        },
      });
    }
  });
}

// ---------- team serije ----------

// Two players a side, all four different, each from its own side's team, with an account that is active
export async function checkLineup(tx: Tx, teams: Pair<number>, players: Pair<Pair<number>>): Promise<void> {
  const all = [...players[0], ...players[1]];
  if (new Set(all).size !== 4) throw new InvalidResultError(LINEUP_ERROR);
  const rows = await tx.teamPlayer.findMany({
    where: {team_id: {in: teams}, player_id: {in: all}, player: {active: true, deleted_at: null}},
    select: {team_id: true, player_id: true},
  });
  const onSide = (side: 0 | 1) => players[side].every((p) => rows.some((r) => r.team_id === teams[side] && r.player_id === p));
  if (!onSide(0) || !onSide(1)) throw new InvalidResultError(LINEUP_ERROR);
}

const lineupRows = (players: Pair<Pair<number>>) => [
  ...players[0].map((player_id) => ({player_id, side: 1})),
  ...players[1].map((player_id) => ({player_id, side: 2})),
];

// Ekipe iz aplikacije → Započni igru: a new serija of the viewer's team against the opponents, with its first partija
// and who plays it. Returns the partija.
export async function startTeamSeries(
  viewer: Viewer,
  req: {team1Id: number; team2Id: number; target: BlokTarget; declarations: boolean; matchEnd?: MatchEnd; dealDir?: DealDir; players: Pair<Pair<number>>}
): Promise<number> {
  if (req.team1Id === req.team2Id) throw new InvalidResultError(SAME_TEAM);
  return prisma.$transaction(async (tx) => {
    const teams = await tx.team.findMany({where: {team_id: {in: [req.team1Id, req.team2Id], not: BYE_TEAM_ID}}, select: {team_id: true}});
    if (teams.length !== 2) throw new NotFoundError(TEAM_NOT_FOUND);
    const mine = await tx.teamPlayer.findUnique({where: {team_id_player_id: {team_id: req.team1Id, player_id: viewer.id}}});
    if (!mine) throw new ForbiddenError(NOT_YOUR_TEAM);
    await checkLineup(tx, [req.team1Id, req.team2Id], req.players);
    const series = await tx.blokSeries.create({
      data: {
        kind: "TEAMS",
        team1_id: req.team1Id,
        team2_id: req.team2Id,
        target: req.target,
        declarations: req.declarations,
        match_end: req.matchEnd ?? DEFAULT_MATCH_END,
        deal_dir: req.dealDir ?? DEFAULT_DEAL_DIR,
        created_by: viewer.id,
        public_id: newPublicId(),
        games: {create: {public_id: newPublicId(), dealer: randomSeat(serverRandom), players: {create: lineupRows(req.players)}}},
      },
      select: {games: {select: {id: true}}},
    });
    return series.games[0].id;
  });
}

// Nova partija of a team serija (Nastavi seriju, or Nova partija on the win screen) with who plays it. A serija has one
// unfinished partija at a time: when there is one, it is the one to go on with (its players stay).
export async function nextTeamGame(viewer: Viewer, seriesId: number, players: Pair<Pair<number>>): Promise<number> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "BlokSeries" WHERE id = ${seriesId} FOR UPDATE`;
    const series = await tx.blokSeries.findUnique({where: {id: seriesId}, select: {id: true, kind: true, owner_id: true, team1_id: true, team2_id: true, deal_dir: true}});
    if (!series || series.kind !== "TEAMS" || series.team1_id == null || series.team2_id == null) throw new NotFoundError(SERIES_NOT_FOUND);
    await assertMayPlay(viewer, series, tx);
    const open = await tx.blokGame.findFirst({where: {series_id: seriesId, finished_at: null}, select: {id: true}});
    if (open) return open.id;
    await checkLineup(tx, [series.team1_id, series.team2_id], players);
    const dealer = await newGameDealer(tx, seriesId, isDealDir(series.deal_dir) ? series.deal_dir : DEFAULT_DEAL_DIR);
    const game = await tx.blokGame.create({data: {series_id: seriesId, public_id: newPublicId(), dealer, players: {create: lineupRows(players)}}, select: {id: true}});
    return game.id;
  });
}
