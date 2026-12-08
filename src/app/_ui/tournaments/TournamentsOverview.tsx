"use client";

import {arrivalAPI} from "@/app/_fetchers/tournament";
import useBurza from "@/app/_hooks/useBurza";
import useEvery from "@/app/_hooks/useEvery";
import useOpenTable from "@/app/_hooks/useOpenTable";
import useStartGame from "@/app/_hooks/useStartGame";
import {useTournaments} from "@/app/_hooks/useTournaments";
import {TournamentCard} from "@/app/_interfaces/tournament";
import {leagueDateString} from "@/app/_lib/dates";
import {liveTournaments, mainTournament as pickMainTournament, turniriTopTournament, upcomingTournaments} from "@/app/_lib/tournaments";
import {BurzaHomeCard, NextNightPlaceholder} from "@/app/_ui/home/HomeCards";
import {StartCard} from "@/app/_ui/home/StartCard";
import {ErrorNote, SectionLabel} from "@/app/_ui/sp";
import {Box} from "@mui/material";
import React, {useState} from "react";
import {ArrivalAction, LEAVE_AT_TABLE, LeaveRow} from "./DayParts";
import {FinishedRow, LiveRow, NextTournamentCard, NoTournamentCard, ResultsButton, TodayCard, UpcomingRow} from "./PlayerParts";

// Početna · Turniri (Claude Design "Natjecanja" S2–S4), also /turniri on its own: the card on top (the player's table
// on the day, else the next tournament: the one they signed up for when two are on the same day), Burza igrača, then
// three rows that each open their list on its own page: Uživo, Nadolazeći turniri and Završeni turniri.

// The tournament the card on top shows (_lib/tournaments: also a tournament being played that the viewer isn't in)
export function mainTournament(list: TournamentCard[], today: string = leagueDateString()): TournamentCard | null {
  return pickMainTournament(list, today);
}

// a tournament is live and the viewer plays in it (the red dot on Početna's Turniri tab)
export const playingToday = (list: TournamentCard[] | null) => (list ?? []).some((t) => t.phase === "active" && t.me?.status === "REGISTERED");

export default function TournamentsOverview({withBurza = false}: {withBurza?: boolean}) {
  const {tournaments, error, reload, refresh} = useTournaments();
  const {table: openTable, loading: tableLoading, reload: reloadTable} = useOpenTable("tournament");
  // the tournaments come in again every 30 s, and the player's table with them on the same tick (#85)
  useEvery(30_000, () => {
    refresh();
    reloadTable();
  });
  const game = useStartGame({scope: "tournament"});
  const {posts} = useBurza();
  const list = tournaments ?? [];
  // the card on top: a tournament being played only for a team still waiting for its next Kolo (DECISIONS 139)
  const main = turniriTopTournament(list, leagueDateString());
  // every one, for anyone: the rows open /turniri/uzivo and /turniri/nadolazeci, the card on top's one included
  const live = liveTournaments(list);
  const upcoming = upcomingTournaments(list, leagueDateString());
  const finished = list.filter((t) => t.phase === "finished").sort((a, b) => b.date.localeCompare(a.date));
  const liveOfTable = openTable ? list.find((t) => t.id === openTable.tournamentId) : undefined;
  // Tu smo and Ipak otkazujemo on the card itself (Potvrda dolaska C2, C3)
  const [arrivalBusy, setArrivalBusy] = useState<ArrivalAction | null>(null);
  const [arrivalError, setArrivalError] = useState<string | null>(null);
  const onArrival = async (action: ArrivalAction) => {
    if (!main || arrivalBusy) return;
    setArrivalBusy(action);
    setArrivalError(null);
    try {
      await arrivalAPI(main.id, action);
      reload();
    } catch (e) {
      setArrivalError(e instanceof Error ? e.message : "Nije spremljeno.");
    }
    setArrivalBusy(null);
  };

  return (
    <>
      {openTable ? (
        <>
          <StartCard table={openTable} starting={game.starting} onStart={game.start} />
          {liveOfTable && <ResultsButton t={liveOfTable} />}
          {liveOfTable?.phase === "active" && liveOfTable.me?.status === "REGISTERED" && (
            <LeaveRow
              {...LEAVE_AT_TABLE}
              onLeave={async () => {
                await arrivalAPI(liveOfTable.id, "leave");
                reload();
              }}
            />
          )}
        </>
      ) : (tableLoading || !tournaments) && !error ? (
        <Box sx={{flex: "none", borderRadius: "24px", viewTransitionName: "table"}}>
          <NextNightPlaceholder />
        </Box>
      ) : main?.phase === "active" ? (
        <>
          <TodayCard t={main} />
          <ResultsButton t={main} />
        </>
      ) : main ? (
        <NextTournamentCard t={main} arrival={{busy: arrivalBusy, onAction: onArrival}} />
      ) : (
        <NoTournamentCard />
      )}
      {error && <ErrorNote onRetry={reload}>{error}</ErrorNote>}
      {arrivalError && <ErrorNote>{arrivalError}</ErrorNote>}
      {game.error && <ErrorNote>{game.error}</ErrorNote>}
      {withBurza && <BurzaHomeCard posts={posts} />}
      {live.length + upcoming.length + finished.length > 0 && <SectionLabel sx={{mt: "6px", mb: "-2px"}}>Raspored</SectionLabel>}
      <LiveRow live={live} />
      <UpcomingRow upcoming={upcoming} />
      <FinishedRow finished={finished} />
    </>
  );
}
