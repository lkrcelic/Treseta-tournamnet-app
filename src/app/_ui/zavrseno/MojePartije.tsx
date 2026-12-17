"use client";

import useLeagueNights from "@/app/_hooks/useLeagueNights";
import useLeagues from "@/app/_hooks/useLeagues";
import useNavStack from "@/app/_hooks/useNavStack";
import {useTournament, useTournamentResults} from "@/app/_hooks/useTournaments";
import {useLeagueGames, useMyLeagueTeam} from "@/app/_hooks/useZavrseno";
import {count, NOUN} from "@/app/_lib/ui/text";
import {GamesGroup, heroOf, leagueGroups, totalsOf, tournamentGames} from "@/app/_lib/ui/zavrseno";
import {color} from "@/app/_styles/tokens";
import {Card, EmptyState, ErrorNote, LoadingRows, PlayerPageTop} from "@/app/_ui/sp";
import PlayerFrame from "@/app/_ui/tournaments/PlayerFrame";
import {Box} from "@mui/material";
import React from "react";
import {GamesGroupView, SeasonTiles} from "./ZavrsenoParts";

// Moje partije (canvas MP1–MP2; DECISIONS 176): the player's team's tables as the app's table cards, under each night's
// date tile and "7. okupljanje" with the team's place and P-N-I · razlika, newest night first; a tournament is one group.

function Sub({children}: {children: React.ReactNode}) {
  return (
    <Box component="p" sx={{m: "-4px 4px 0", fontSize: 14, color: color.muted}}>
      {children}
    </Box>
  );
}

const loading = (
  <Card>
    <LoadingRows rows={6} height={88} />
  </Card>
);

export function LeagueGamesPage({leagueId}: {leagueId: number}) {
  const leagues = useLeagues(leagueId);
  const league = leagues.find((l) => l.id === leagueId) ?? null;
  const nav = useNavStack("Moje partije", `/league/${leagueId}/standings`);
  const team = useMyLeagueTeam(leagueId);
  const {tables, error, reload} = useLeagueGames(leagueId, team?.team_id ?? null);
  const {nights} = useLeagueNights(leagueId);
  const played = (nights ?? []).filter((n) => n.rounds > 0).map((n) => n.date);
  const placeOf = (date: string) => {
    const n = (nights ?? []).find((x) => x.date === date);
    return n?.place?.name ?? n?.location?.name ?? league?.location?.name ?? null;
  };
  const groups: GamesGroup[] = team && tables ? leagueGroups({tables, teamId: team.team_id, nights: played, placeName: placeOf}) : [];
  const all = groups.flatMap((g) => g.tables);
  const season = team ? totalsOf(all, team.team_id) : null;

  return (
    <PlayerFrame active="league" eyebrow="Liga">
      <PlayerPageTop kind="Liga" title="Moje partije" nav={nav} />
      {team && <Sub>{[league?.name, team.team_name].filter(Boolean).join(" · ")}</Sub>}
      {team === null ? (
        <Card>
          <EmptyState>Tvoja ekipa ne igra u ovoj ligi.</EmptyState>
        </Card>
      ) : error && !tables ? (
        <ErrorNote onRetry={reload}>{error}</ErrorNote>
      ) : !tables || team === undefined ? (
        loading
      ) : groups.length === 0 ? (
        <Card>
          <EmptyState>Tvoja ekipa još nije odigrala nijednu partiju u ovoj ligi.</EmptyState>
        </Card>
      ) : (
        <>
          {season && <SeasonTiles games={all.length} record={season} diff={season.diff} />}
          {groups.map((g) => (
            <GamesGroupView key={g.date} group={g} league tableHref={(t) => `/league/${leagueId}/daily-standings/table/${t.id}`} />
          ))}
        </>
      )}
    </PlayerFrame>
  );
}

export function TournamentGamesPage({id}: {id: number}) {
  const nav = useNavStack("Moje partije", `/turniri/${id}`);
  const {tournament: t} = useTournament(id);
  const {results: r, error, reload} = useTournamentResults(id);
  const games = r ? tournamentGames(r) : [];
  const team = r?.my_team_id ?? null;
  const hero = r ? heroOf(r.standings, team) : null;
  const totals = team != null ? totalsOf(games, team) : null;
  const group: GamesGroup | null =
    r && team != null && totals
      ? {
          date: r.date,
          title: r.name,
          sub: [t?.location.name, count(r.rounds, NOUN.kolo)].filter(Boolean).join(" · "),
          place: hero?.kind === "mine" ? hero.place : null,
          record: totals,
          diff: totals.diff,
          tables: games,
        }
      : null;

  return (
    <PlayerFrame>
      <PlayerPageTop kind="Turnir" title="Moje partije" nav={nav} />
      {r && hero?.kind === "mine" && <Sub>{[r.name, hero.team].join(" · ")}</Sub>}
      {error && !r ? (
        <ErrorNote onRetry={reload}>{error}</ErrorNote>
      ) : !r ? (
        loading
      ) : !group || games.length === 0 ? (
        <Card>
          <EmptyState>Tvoja ekipa nije igrala na ovom turniru.</EmptyState>
        </Card>
      ) : (
        <GamesGroupView group={group} league={false} tableHref={(g) => `/turniri/${id}/stol/${g.id}`} />
      )}
    </PlayerFrame>
  );
}
