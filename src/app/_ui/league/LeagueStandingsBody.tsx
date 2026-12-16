"use client";

import {splitPodium, StandingsMovement, StandingsRow} from "@/app/_lib/ui/standings";
import {Card, EmptyState, ErrorNote, LoadingRows, MovementNote, Podium, ScrollCard, StandingsGrid, StandingsRows} from "@/app/_ui/sp";
import {Box} from "@mui/material";
import React from "react";

// A league's season table (Ukupni poredak) under a page's header: the podium for the top three, then everyone else,
// with the +/− since the league's previous night. Drawn by the league's standings page and by Dnevni poredak's first
// tab. scrollRef: the list that scrolls (the phone's card, the desktop's table), for the page's scroll memory.
// Treseta: leagueName is the table's name in its caption, with the conference picked ("Liga · Sjever").
export function LeagueStandingsBody({
  desktop,
  rows,
  movement,
  loading,
  error,
  onRetry,
  leagueName,
  rowHref,
  scrollRef,
  emptyText,
}: {
  desktop: boolean;
  rows: StandingsRow[];
  movement: StandingsMovement;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  leagueName: string;
  rowHref?: (row: StandingsRow) => string | null;
  scrollRef: (el: HTMLElement | null) => void;
  // Treseta: a conference's view with no teams says so
  emptyText?: string;
}) {
  if (error) return <ErrorNote onRetry={onRetry}>{error}</ErrorNote>;
  if (loading) {
    return desktop ? (
      <Card sx={{flex: 1, overflow: "hidden"}}>
        <LoadingRows rows={10} height={56} />
      </Card>
    ) : (
      <ScrollCard>
        <LoadingRows rows={8} />
      </ScrollCard>
    );
  }
  if (rows.length === 0) {
    return (
      <Card>
        <EmptyState>{emptyText ?? "Još nema rezultata u ovoj ligi."}</EmptyState>
      </Card>
    );
  }
  const {podium, rest} = splitPodium(rows);
  if (desktop) {
    // the +/− (since the league's previous night) is the last column, a pill on the podium and a note under the
    // table, which stays put while the rows scroll
    const grid = (
      <StandingsGrid
        rows={podium.length ? rest : rows}
        columns={["played", "wins", "draws", "losses"]}
        showLive={false}
        showMovement={movement.show}
        caption={`Ukupni poredak: ${leagueName}`}
        rowHref={rowHref}
      />
    );
    return (
      <>
        <Podium rows={podium} showMovement={movement.show} rowHref={rowHref} />
        {movement.show && movement.since ? (
          <Card sx={{flex: 1, minHeight: 0, display: "flex", flexDirection: "column", overflow: "hidden", borderRadius: "24px"}}>
            <Box ref={scrollRef} sx={{flex: 1, minHeight: 0, overflowY: "auto"}}>
              {grid}
            </Box>
            <MovementNote since={movement.since} />
          </Card>
        ) : (
          <Card ref={scrollRef} sx={{flex: 1, minHeight: 0, overflowY: "auto", borderRadius: "24px"}}>
            {grid}
          </Card>
        )}
      </>
    );
  }
  return (
    <ScrollCard ref={scrollRef} aria-label={`Ukupni poredak: ${leagueName}`}>
      <StandingsRows rows={podium.length ? rest : rows} podium={podium} withPlayed head showMovement={movement.show} rowHref={rowHref} />
    </ScrollCard>
  );
}
