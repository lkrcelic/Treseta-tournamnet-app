import {prisma} from "@/app/_lib/prisma";
import type {Side} from "@/app/_lib/game/scoring";
import {handStats, type Pair, tallyAfterEach} from "@/app/_lib/blok/rules";
import {orderRoster, suggestLineup, viewerSideOf} from "@/app/_lib/blok/view";
import {NotFoundError} from "@/app/_lib/service/admin/tables";
import {ForbiddenError} from "@/app/_lib/auth/forbidden";
import {BYE_TEAM_ID} from "@/app/_lib/bye";
import {displayName} from "@/app/_lib/players/names";
import type {Viewer} from "@/app/_lib/players/privacy";
import {PLAYER_PHOTO, photoContext, TEAM_PHOTO} from "@/app/_lib/service/players/photos";
import type {BlokHistoryGame, BlokLineupView, BlokPublicView, BlokSeriesRow, BlokTeamsView, BlokTeamView} from "@/app/_interfaces/blok";
import {assertMayPlay, GAME_NOT_FOUND, HAND_SELECT, handView, myTeamIds, SERIES_NOT_FOUND, SERIES_SELECT, seriesFigures, sidesOf, viewerSide} from "./core";
import {NOT_YOUR_TEAM, TEAM_NOT_FOUND} from "./series";

// What Blok's screens read: the viewer's serije (home, Nastavi seriju), the teams to pick from, Tko igra ovu partiju?,
// Povijest, and the public result pages.

const latest = (...dates: (Date | null | undefined)[]) => dates.reduce<Date | null>((a, d) => (d && (!a || d > a) ? d : a), null);

// Every serija of the viewer: their Mi · Vi and every serija of a team they play in (answer 44: all of them)
export async function homeSeries(viewer: Viewer): Promise<BlokSeriesRow[]> {
  const teamIds = await myTeamIds(viewer);
  const series = await prisma.blokSeries.findMany({
    where: {OR: [{kind: "MI_VI", owner_id: viewer.id}, {team1_id: {in: teamIds}}, {team2_id: {in: teamIds}}]},
    select: {
      ...SERIES_SELECT,
      games: {select: {id: true, winner: true, score1: true, score2: true, finished_at: true, played_at: true, _count: {select: {hands: true}}}, orderBy: {id: "asc"}},
    },
  });
  return Promise.all(
    series.map(async (s): Promise<BlokSeriesRow> => {
      const figures = seriesFigures(s.games.map((g) => ({...g, hands: []})));
      const open = s.games.find((g) => g.finished_at == null);
      const last = latest(s.created_at, ...s.games.map((g) => g.finished_at ?? g.played_at));
      const lastFinished = s.games.reduce<(typeof s.games)[number] | null>((best, g) => (g.finished_at && (!best?.finished_at || g.finished_at >= best.finished_at) ? g : best), null);
      return {
        id: s.id,
        kind: s.kind,
        target: s.target,
        declarations: s.declarations,
        sides: await sidesOf(s, viewer),
        viewerSide: viewerSide(s, teamIds),
        tally: figures.tally,
        points: figures.points,
        createdAt: s.created_at.toISOString(),
        lastPlayedAt: (last ?? s.created_at).toISOString(),
        open: open && open._count.hands > 0 ? {gameId: open.id, score: [open.score1, open.score2], hands: open._count.hands, playedAt: open.played_at.toISOString()} : null,
        lastGameId: lastFinished?.id ?? null,
      };
    })
  );
}

// "Dodaj ga" leaves the opponents to register and make their own team (answer 38); a team of fewer than two players
// with an account can't play a partija, so it isn't offered
async function playableTeams() {
  const teams = await prisma.team.findMany({
    where: {team_id: {not: BYE_TEAM_ID}},
    select: {team_id: true, team_name: true, ...TEAM_PHOTO, teamPlayers: {where: {player: {active: true, deleted_at: null}}, select: {player_id: true}}},
    orderBy: {team_name: "asc"},
  });
  return teams.filter((t) => t.teamPlayers.length >= 2);
}

// Ekipe iz aplikacije: the viewer's teams, the others, and how each pair of them stands in Blok (all their serije)
export async function blokTeams(viewer: Viewer): Promise<BlokTeamsView> {
  const [teamIds, teams, photos] = await Promise.all([myTeamIds(viewer), playableTeams(), photoContext(viewer)]);
  const view = (t: (typeof teams)[number]): BlokTeamView => ({id: t.team_id, name: t.team_name, players: t.teamPlayers.length, photoUrl: photos.team(t)});
  const series = await prisma.blokSeries.findMany({
    where: {kind: "TEAMS", OR: [{team1_id: {in: teamIds}}, {team2_id: {in: teamIds}}]},
    select: {team1_id: true, team2_id: true, created_at: true, games: {where: {winner: {not: null}}, select: {winner: true, finished_at: true}}},
  });
  const pairs = new Map<string, {a: number; b: number; wins: Pair<number>; lastPlayedAt: string}>();
  for (const s of series) {
    for (const [mine, other, mySide] of [
      [s.team1_id!, s.team2_id!, 1],
      [s.team2_id!, s.team1_id!, 2],
    ] as const) {
      if (!teamIds.includes(mine)) continue;
      const key = `${mine}:${other}`;
      const p = pairs.get(key) ?? {a: mine, b: other, wins: [0, 0] as Pair<number>, lastPlayedAt: s.created_at.toISOString()};
      for (const g of s.games) {
        if (g.winner === mySide) p.wins[0] += 1;
        else p.wins[1] += 1;
        const at = g.finished_at?.toISOString();
        if (at && at > p.lastPlayedAt) p.lastPlayedAt = at;
      }
      pairs.set(key, p);
    }
  }
  return {
    mine: teams.filter((t) => teamIds.includes(t.team_id)).map(view),
    others: teams.filter((t) => !teamIds.includes(t.team_id)).map(view),
    pairs: Array.from(pairs.values()),
  };
}

const ROSTER = {
  team_id: true,
  team_name: true,
  founder_id1: true,
  founder_id2: true,
  ...TEAM_PHOTO,
  teamPlayers: {
    where: {player: {active: true, deleted_at: null}},
    select: {player: {select: {id: true, first_name: true, last_name: true, username: true, ...PLAYER_PHOTO}}},
  },
} as const;

// Tko igra ovu partiju? (BlokPoziv): both teams' players, and who is suggested: the players of the serija's last
// partija while they are still in their teams, else the viewer and a teammate against the opponents' first two
// (founders first, then by name)
export async function blokLineup(viewer: Viewer, q: {seriesId?: number; team1Id?: number; team2Id?: number}): Promise<BlokLineupView> {
  let teams: Pair<number>;
  let last: {player_id: number; side: number}[] = [];
  let mySide: Side = 1;
  if (q.seriesId != null) {
    const s = await prisma.blokSeries.findUnique({where: {id: q.seriesId}, select: {kind: true, owner_id: true, team1_id: true, team2_id: true, games: {orderBy: {id: "desc"}, take: 1, select: {players: {select: {player_id: true, side: true}}}}}});
    if (!s || s.kind !== "TEAMS" || s.team1_id == null || s.team2_id == null) throw new NotFoundError(SERIES_NOT_FOUND);
    await assertMayPlay(viewer, s);
    teams = [s.team1_id, s.team2_id];
    last = s.games[0]?.players ?? [];
    mySide = viewerSideOf(teams, await myTeamIds(viewer));
  } else {
    if (q.team1Id == null || q.team2Id == null) throw new NotFoundError(TEAM_NOT_FOUND);
    teams = [q.team1Id, q.team2Id];
    const mine = await prisma.teamPlayer.findUnique({where: {team_id_player_id: {team_id: q.team1Id, player_id: viewer.id}}});
    if (!mine) throw new ForbiddenError(NOT_YOUR_TEAM);
  }
  const [rows, photos] = await Promise.all([prisma.team.findMany({where: {team_id: {in: teams}}, select: ROSTER}), photoContext(viewer)]);
  const side = (teamId: number) => {
    const t = rows.find((r) => r.team_id === teamId);
    if (!t) throw new NotFoundError(TEAM_NOT_FOUND);
    const players = orderRoster(
      t.teamPlayers.map(({player}) => ({id: player.id, name: displayName(player), username: player.username, photoUrl: photos.player(player)})),
      [t.founder_id1, t.founder_id2]
    );
    return {team: {id: t.team_id, name: t.team_name, players: players.length, photoUrl: photos.team(t)}, players};
  };
  const sides: BlokLineupView["sides"] = [side(teams[0]), side(teams[1])];
  const suggested = suggestLineup(
    [sides[0].players.map((p) => p.id), sides[1].players.map((p) => p.id)],
    last.map((p) => ({playerId: p.player_id, side: p.side as Side})),
    viewer.id,
    mySide
  );
  return {sides, suggested, viewerSide: mySide};
}

// Povijest (BlokPovijest, answer 9's team partije only): every finished partija of the viewer's teams, with the
// serija's tally after it
export async function blokHistory(viewer: Viewer): Promise<BlokHistoryGame[]> {
  const teamIds = await myTeamIds(viewer);
  const series = await prisma.blokSeries.findMany({
    where: {kind: "TEAMS", OR: [{team1_id: {in: teamIds}}, {team2_id: {in: teamIds}}]},
    select: {...SERIES_SELECT, games: {where: {winner: {not: null}}, select: {id: true, public_id: true, winner: true, score1: true, score2: true, finished_at: true}, orderBy: {finished_at: "asc"}}},
  });
  const out: BlokHistoryGame[] = [];
  for (const s of series) {
    const sides = await sidesOf(s, viewer);
    const mySide = viewerSide(s, teamIds);
    tallyAfterEach(s.games.map((g) => ({...g, winner: g.winner as Side}))).forEach(({game, tally}, i) => {
      out.push({
        id: game.id,
        publicId: game.public_id,
        seriesId: s.id,
        finishedAt: game.finished_at!.toISOString(),
        first: i === 0,
        target: s.target,
        declarations: s.declarations,
        sides,
        viewerSide: mySide,
        score: [game.score1, game.score2],
        tallyAfter: tally,
      });
    });
  }
  return out;
}

// The public result page of a partija (answer 9), readable without an account: the sides' names, the score, the
// stats, the serija's tally after it. A guest's Mi · Vi has no copy on the server, so it has none.
export async function publicGame(publicId: string): Promise<BlokPublicView> {
  const game = await prisma.blokGame.findUnique({
    where: {public_id: publicId},
    select: {id: true, series_id: true, winner: true, score1: true, score2: true, finished_at: true, played_at: true, hands: {select: HAND_SELECT, orderBy: {id: "asc"}}, series: {select: SERIES_SELECT}},
  });
  if (!game) throw new NotFoundError(GAME_NOT_FOUND);
  const earlier = await prisma.blokGame.findMany({
    where: {series_id: game.series_id, winner: {not: null}, ...(game.finished_at ? {finished_at: {lte: game.finished_at}} : {})},
    select: {winner: true},
  });
  const tally: Pair<number> = [earlier.filter((g) => g.winner === 1).length, earlier.filter((g) => g.winner === 2).length];
  const sides = await sidesOf(game.series, null);
  return {
    kind: "game",
    target: game.series.target,
    declarations: game.series.declarations,
    sides: [{name: sides[0].name}, {name: sides[1].name}],
    score: [game.score1, game.score2],
    tally,
    stats: handStats(game.hands.map(handView)),
    winner: (game.winner as Side | null) ?? null,
    lastPlayedAt: (game.finished_at ?? game.played_at).toISOString(),
  };
}

// The public Ukupno of a serija: the tally, each side's points and the stats over its finished partije
export async function publicSeries(publicId: string): Promise<BlokPublicView> {
  const series = await prisma.blokSeries.findUnique({
    where: {public_id: publicId},
    select: {...SERIES_SELECT, games: {where: {winner: {not: null}}, select: {winner: true, score1: true, score2: true, finished_at: true, hands: {select: HAND_SELECT}}}},
  });
  if (!series) throw new NotFoundError(SERIES_NOT_FOUND);
  const figures = seriesFigures(series.games);
  const sides = await sidesOf(series, null);
  const last = latest(series.created_at, ...series.games.map((g) => g.finished_at));
  return {
    kind: "series",
    target: series.target,
    declarations: series.declarations,
    sides: [{name: sides[0].name}, {name: sides[1].name}],
    score: figures.points,
    tally: figures.tally,
    stats: figures.stats,
    winner: null,
    lastPlayedAt: (last ?? series.created_at).toISOString(),
  };
}
