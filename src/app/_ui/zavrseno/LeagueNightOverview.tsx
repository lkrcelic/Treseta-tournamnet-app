"use client";

import useLeagueNights from "@/app/_hooks/useLeagueNights";
import useLeagues from "@/app/_hooks/useLeagues";
import useNavStack from "@/app/_hooks/useNavStack";
import {useDailyData, useLeagueStandings} from "@/app/_hooks/useStandings";
import {useLeagueGames, useMyLeagueTeam, useMyRatingOn} from "@/app/_hooks/useZavrseno";
import {leagueNightString} from "@/app/_lib/dates";
import {formatChange} from "@/app/_lib/ui/ratings";
import {count, NOUN} from "@/app/_lib/ui/text";
import {heroOf, leagueRows, myGames, nightFacts, placeIn, recordLabel, seasonLine, shortDate, totalsOf} from "@/app/_lib/ui/zavrseno";
import {Card, EmptyState, ErrorNote, LoadingRows, PlayerPageTop} from "@/app/_ui/sp";
import PlayerFrame from "@/app/_ui/tournaments/PlayerFrame";
import React from "react";
import {OverviewHero, OverviewList, useShare} from "./ZavrsenoParts";

// A played league night's start screen (canvas NZ L1–L4; DECISIONS 176), opened from Natjecanja · Završeno and Moja
// natjecanja. The navy card is always that night's (the user, 17.12.: also once the league is over): Vaša večer when the
// player's team played it, otherwise the night's winner with the 2nd and 3rd and who leads the season (its champion once
// the league is over). The rows: Ukupni poredak (final once over), Okupljanja (the night's Dnevni poredak and kola),
// Statistika (Uskoro dolazi), Moje partije (while the league is the player's), Ekipe, Raspored.
export default function LeagueNightOverview({leagueId, date}: {leagueId: number; date: string}) {
  const leagues = useLeagues(leagueId);
  const league = leagues.find((l) => l.id === leagueId) ?? null;
  const nav = useNavStack(league ? league.name : null, "/natjecanja");
  const {nights, error: nightsError} = useLeagueNights(leagueId);
  const {data, error, reload} = useDailyData(leagueId, date);
  const after = useLeagueStandings(leagueId, date);
  const now = useLeagueStandings(leagueId);
  const team = useMyLeagueTeam(leagueId);
  const games = useLeagueGames(leagueId, team?.team_id ?? null);
  const rating = useMyRatingOn(date);
  const share = useShare(league ? `${league.name} · ${shortDate(date)}` : "Liga", league ? `${league.name}: poredak večeri ${shortDate(date)}` : "");

  const {ordinal, ...season} = nightFacts(nights ?? [], date, leagueNightString());
  const night = (nights ?? []).find((n) => n.date === date) ?? null;
  const ended = league?.ended === true;

  const teamId = team?.team_id ?? null;
  const hero = data ? heroOf(data.standings, teamId, rating) : null;
  const overallAfter = after.standings ?? [];
  const overallNow = now.standings ?? [];
  const leaderAfter = overallAfter[0]?.team.team_name ?? null;
  const leaderNow = overallNow[0]?.team.team_name ?? null;
  const own = teamId != null && games.tables ? myGames(games.tables, teamId) : null;
  const ownTotals = own && teamId != null ? totalsOf(own, teamId) : null;
  const placeName = night?.place?.name ?? night?.location?.name ?? league?.location?.name ?? null;

  const rows = leagueRows({
    leagueId,
    date,
    ended,
    teams: overallNow.length || league?.teamCount || 0,
    leader: leaderNow,
    myTeamId: teamId,
    myOverallPlace: placeIn(overallNow, teamId),
    myGames: own ? {count: own.length, wins: ownTotals?.wins ?? 0} : null,
    ...season,
  });
  const leaders = seasonLine(ended, leaderAfter, leaderNow);

  const loadError = error ?? nightsError;
  return (
    <PlayerFrame active="league" eyebrow="Liga">
      <PlayerPageTop kind="Liga" title={league?.name ?? "Liga"} nav={nav} right={share.button} />
      {share.notice && (
        <Card role="status" sx={{p: "10px 16px", fontSize: 14}}>
          {share.notice}
        </Card>
      )}
      {loadError && !data ? (
        <ErrorNote onRetry={reload}>{loadError}</ErrorNote>
      ) : !data || !nights ? (
        <Card>
          <LoadingRows rows={6} height={56} />
        </Card>
      ) : !hero ? (
        <Card>
          <EmptyState>Te večeri nije odigrano nijedno kolo.</EmptyState>
        </Card>
      ) : (
        <>
          <OverviewHero
            hero={hero}
            title="Vaša večer"
            winnerTitle="Pobjednik večeri"
            meta={[shortDate(date), ordinal > 0 ? `${ordinal}. okupljanje` : null].filter(Boolean).join(" · ")}
            tiles={
              hero.kind === "mine"
                ? [
                    {value: recordLabel(hero.record), label: "P · N · I"},
                    {value: formatChange(hero.diff), label: "razlika"},
                    ...(placeIn(overallAfter, teamId) != null ? [{value: `${placeIn(overallAfter, teamId)}.`, label: "ukupno"}] : []),
                  ]
                : []
            }
            podiumFigure={(p) => recordLabel(p.record)}
            footer={
              hero.kind === "mine" ? null : (
                <>
                  {[count(hero.of, NOUN.ekipa), placeName].filter(Boolean).join(" · ")}
                  {leaders && (
                    <>
                      {` · ${leaders.label} `}
                      <strong>{leaders.team}</strong>
                    </>
                  )}
                </>
              )
            }
          />
          <OverviewList label="Liga" rows={rows} />
        </>
      )}
    </PlayerFrame>
  );
}
