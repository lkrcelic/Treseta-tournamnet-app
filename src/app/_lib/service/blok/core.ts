import {randomBytes, randomInt} from "node:crypto";
import {type DealDir, DEFAULT_DEAL_DIR, firstDealer, isDealDir, isSeat, type Seat} from "@/app/_lib/blok/dealer";
import {Prisma} from "@prisma/client";
import {prisma} from "@/app/_lib/prisma";
import {zvanjaColumns, type Side} from "@/app/_lib/game/scoring";
import {addStats, type BlokHand, handStats, NO_STATS, type Pair, seriesTally, type SideStats} from "@/app/_lib/blok/rules";
import {viewerSideOf} from "@/app/_lib/blok/view";
import {NotFoundError} from "@/app/_lib/service/admin/tables";
import {isDbId} from "@/app/_lib/helpers/query/dbId";
import {ForbiddenError} from "@/app/_lib/auth/forbidden";
import {PLAYER_PHOTO, photoContext, TEAM_PHOTO} from "@/app/_lib/service/players/photos";
import {displayName} from "@/app/_lib/players/names";
import type {Viewer} from "@/app/_lib/players/privacy";
import type {BlokGameView, BlokHandView, BlokPlayerView, BlokSeriesView, BlokSideView} from "@/app/_interfaces/blok";

// Trešeta blok on the server: who may do what in a serija, and its rows turned into what the screens read.

export type Tx = Prisma.TransactionClient;
type Db = Tx | typeof prisma;

export const SERIES_NOT_FOUND = "Serija ne postoji.";
export const GAME_NOT_FOUND = "Partija ne postoji.";
export const NOT_YOUR_TEAMS = "Ovo nije serija tvoje ekipe.";

// the address of a public result page: 16 random bytes, unguessable (answer 9)
export const newPublicId = () => randomBytes(16).toString("base64url");

const TEAM_SIDE = {select: {team_id: true, team_name: true, ...TEAM_PHOTO}} as const;

export const SERIES_SELECT = {
  id: true,
  kind: true,
  owner_id: true,
  team1_id: true,
  team2_id: true,
  target: true,
  declarations: true,
  match_end: true,
  deal_dir: true,
  public_id: true,
  created_at: true,
  team1: TEAM_SIDE,
  team2: TEAM_SIDE,
} as const;

export type SeriesRow = Prisma.BlokSeriesGetPayload<{select: typeof SERIES_SELECT}>;

export const HAND_SELECT = {
  id: true,
  game_points1: true,
  game_points2: true,
  team1_zvanja3: true,
  team1_zvanja4: true,
  team2_zvanja3: true,
  team2_zvanja4: true,
  total_points1: true,
  total_points2: true,
  custom: true,
  dosta_side: true,
} as const;
export type HandRow = Prisma.BlokHandGetPayload<{select: typeof HAND_SELECT}>;

export function handView(h: HandRow): BlokHandView {
  return {
    id: h.id,
    gamePoints: [h.game_points1, h.game_points2],
    zvanja: [
      {3: h.team1_zvanja3, 4: h.team1_zvanja4},
      {3: h.team2_zvanja3, 4: h.team2_zvanja4},
    ],
    custom: h.custom,
    dosta: h.dosta_side === 1 || h.dosta_side === 2 ? (h.dosta_side as Side) : null,
    totals: [h.total_points1, h.total_points2],
  };
}

// the hand's columns, from a hand scored by rules.ts
export function handData(h: BlokHand) {
  return {
    game_points1: h.gamePoints[0],
    game_points2: h.gamePoints[1],
    ...zvanjaColumns(h.zvanja[0], h.zvanja[1]),
    total_points1: h.totals[0],
    total_points2: h.totals[1],
    custom: h.custom,
    dosta_side: h.dosta,
  };
}

// the teams the viewer plays in
export async function myTeamIds(viewer: Viewer, db: Db = prisma): Promise<number[]> {
  const rows = await db.teamPlayer.findMany({where: {player_id: viewer.id}, select: {team_id: true}});
  return rows.map((r) => r.team_id);
}

// May the viewer play this serija? Mi · Vi is its owner's alone (another's is "not found"); a team serija is every
// player's of either team (answer 23).
export async function assertMayPlay(viewer: Viewer, series: {kind: string; owner_id: number | null; team1_id: number | null; team2_id: number | null}, db: Db = prisma): Promise<void> {
  if (series.kind === "MI_VI") {
    if (series.owner_id !== viewer.id) throw new NotFoundError(SERIES_NOT_FOUND);
    return;
  }
  const teams = [series.team1_id, series.team2_id].filter((t): t is number => t != null);
  const member = await db.teamPlayer.findFirst({where: {player_id: viewer.id, team_id: {in: teams}}, select: {team_id: true}});
  if (!member) throw new ForbiddenError(NOT_YOUR_TEAMS);
}

export const MI_VI_SIDES: Pair<BlokSideView> = [
  {name: "Mi", teamId: null, photoUrl: null},
  {name: "Vi", teamId: null, photoUrl: null},
];

// The two sides as the screens name them: Mi and Vi, or the teams with the photos this viewer may see
export async function sidesOf(series: SeriesRow, viewer: Viewer | null): Promise<Pair<BlokSideView>> {
  if (series.kind === "MI_VI" || !series.team1 || !series.team2) return MI_VI_SIDES;
  const photos = viewer ? await photoContext(viewer) : null;
  const side = (t: NonNullable<SeriesRow["team1"]>): BlokSideView => ({name: t.team_name, teamId: t.team_id, photoUrl: photos ? photos.team(t) : null});
  return [side(series.team1), side(series.team2)];
}

export function viewerSide(series: SeriesRow, teamIds: number[]): Side {
  return series.kind === "MI_VI" ? 1 : viewerSideOf([series.team1_id, series.team2_id], teamIds);
}

type GameWithHands = {winner: number | null; score1: number; score2: number; hands: HandRow[]};

export function seriesFigures(games: GameWithHands[]): {tally: Pair<number>; points: Pair<number>; stats: Pair<SideStats>; games: number} {
  const finished = games.filter((g) => g.winner != null);
  const t = seriesTally(finished.map((g) => ({winner: g.winner as Side, score: [g.score1, g.score2]})));
  const stats = finished.reduce<Pair<SideStats>>((acc, g) => addStats(acc, handStats(g.hands.map(handView))), [NO_STATS, NO_STATS]);
  return {tally: t.wins, points: t.points, stats, games: t.games};
}

export const GAME_SELECT = {
  id: true,
  series_id: true,
  score1: true,
  score2: true,
  winner: true,
  finished_at: true,
  played_at: true,
  public_id: true,
  dealer: true,
  hands: {select: HAND_SELECT, orderBy: {id: "asc"}},
  players: {select: {side: true, player: {select: {id: true, first_name: true, last_name: true, username: true, ...PLAYER_PHOTO}}}},
} as const;
export type GameRow = Prisma.BlokGameGetPayload<{select: typeof GAME_SELECT}>;

// A partija as the scorepad and its win screen read it, with its serija's tally and stats over the finished partije,
// for a player who may play it (assertMayPlay); the public ids go with it for Podijeli's Poveznica. A finished partija's
// win screen counts the serija as it stood when that partija ended (DECISIONS 125: an older one opened from Povijest
// shows the screen as it was then), as its public page does.
export async function gameView(gameId: number, viewer: Viewer): Promise<BlokGameView> {
  const game = await prisma.blokGame.findUnique({where: {id: gameId}, select: {...GAME_SELECT, series: {select: SERIES_SELECT}}});
  if (!game) throw new NotFoundError(GAME_NOT_FOUND);
  await assertMayPlay(viewer, game.series);
  return buildGameView(game, game.series, viewer);
}

export async function buildGameView(game: GameRow, series: SeriesRow, viewer: Viewer): Promise<BlokGameView> {
  const where = {series_id: series.id, winner: {not: null}, ...(game.finished_at ? {finished_at: {lte: game.finished_at}} : {})};
  // The serija's stats are shown only on a finished partija's win screen. The scorepad re-reads an open partija every
  // 15 s and shows only the tally and points, so it doesn't read the hands of every earlier partija (issue 148).
  const finishedGames =
    game.winner != null
      ? prisma.blokGame.findMany({where, select: {winner: true, score1: true, score2: true, hands: {select: HAND_SELECT}}})
      : prisma.blokGame.findMany({where, select: {winner: true, score1: true, score2: true}}).then((gs) => gs.map((g) => ({...g, hands: []})));
  const [teamIds, sides, all, photos] = await Promise.all([myTeamIds(viewer), sidesOf(series, viewer), finishedGames, photoContext(viewer)]);
  const figures = seriesFigures(all);
  const hands = game.hands.map(handView);
  const seriesView: BlokSeriesView = {
    id: series.id,
    kind: series.kind,
    target: series.target,
    declarations: series.declarations,
    matchEnd: series.match_end,
    dealDir: isDealDir(series.deal_dir) ? series.deal_dir : DEFAULT_DEAL_DIR,
    publicId: series.public_id,
    sides,
    viewerSide: viewerSide(series, teamIds),
    ...figures,
  };
  const players: BlokPlayerView[] = game.players.map(({side, player}) => ({
    id: player.id,
    name: displayName(player),
    username: player.username,
    side: side as Side,
    photoUrl: photos.player(player),
  }));
  return {
    id: game.id,
    publicId: game.public_id,
    series: seriesView,
    hands,
    score: [game.score1, game.score2],
    winner: (game.winner as Side | null) ?? null,
    finishedAt: game.finished_at?.toISOString() ?? null,
    players,
    stats: handStats(hands),
    dealer: isSeat(game.dealer) ? game.dealer : null,
  };
}

// Tko miješa: the first dealer of a new partija of this serija, from its last finished partija (_lib/blok/dealer.ts)
export async function newGameDealer(tx: Tx, seriesId: number, dir: DealDir): Promise<Seat> {
  const last = await tx.blokGame.findFirst({
    where: {series_id: seriesId, winner: {not: null}},
    orderBy: [{finished_at: "desc"}, {id: "desc"}],
    select: {winner: true, hands: {select: {dealer: true}, orderBy: {id: "desc"}, take: 1}},
  });
  const lastDealer = last?.hands[0]?.dealer;
  return firstDealer(last ? {lastDealer: isSeat(lastDealer) ? lastDealer : null, winner: last.winner as Side} : null, dir, serverRandom);
}

export const serverRandom = () => randomInt(1_000_000) / 1_000_000;

// Locks the partija's row for a change (a hand, Završi partiju, Restart), so two phones can't write it at once
export async function lockGame(tx: Tx, gameId: number) {
  await tx.$queryRaw`SELECT id FROM "BlokGame" WHERE id = ${gameId} FOR UPDATE`;
  const game = await tx.blokGame.findUnique({
    where: {id: gameId},
    select: {
      id: true,
      score1: true,
      score2: true,
      finished_at: true,
      winner: true,
      dealer: true,
      series: {select: {id: true, kind: true, owner_id: true, team1_id: true, team2_id: true, target: true, declarations: true, match_end: true, deal_dir: true}},
    },
  });
  if (!game) throw new NotFoundError(GAME_NOT_FOUND);
  return game;
}

// an id from the address: one that can't be a row is a partija or serija that doesn't exist (404, not a 500)
export function idFrom(param: string, notFound: string): number {
  const n = Number(param);
  if (!isDbId(n)) throw new NotFoundError(notFound);
  return n;
}
