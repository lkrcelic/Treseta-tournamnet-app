"use client";

import useConferences from "@/app/_hooks/useConferences";
import type {OpenTable} from "@/app/_hooks/useOpenTable";
import useStartGame from "@/app/_hooks/useStartGame";
import {useDailyData, useLeagueStandings} from "@/app/_hooks/useStandings";
import type {useTournamentResults} from "@/app/_hooks/useTournaments";
import type {MyLeague} from "@/app/_interfaces/burza";
import {standingsTeamHref, toStandingsRows, type StandingsRow} from "@/app/_lib/ui/standings";
import {toTableRows, type TableRow} from "@/app/_lib/ui/tables";
import {kolaLabel, mineFirst, openPill, placeKola, placeMark, swipeTo, tableCue} from "@/app/_lib/ui/livePanel";
import {TransitionLink} from "@/app/_lib/viewTransitions";
import {color, font, shadow, tint} from "@/app/_styles/tokens";
import {Card, EmptyState, ErrorNote, InitialsAvatar, LoadingRows, PillTabs, tabPanelProps, TeamLabel} from "@/app/_ui/sp";
import EmojiEventsRoundedIcon from "@mui/icons-material/EmojiEventsRounded";
import {PhoneRoundTables, type TableTarget} from "@/app/league/[leagueId]/daily-standings/ui/RoundTables";
import {Box} from "@mui/material";
import React, {useRef, useState} from "react";

// Status 3 of Početna, under the blue box ("Belatronika — navigacija" PocS3cU, PocS3cK7, PocS3bF, PocS3bKoloA2;
// REDESIGN_PLAN.md package 2b): the competition's standings and Kola in place, chosen with pills. A league night has
// Ukupni poredak · Dnevni poredak · Kolo 1 … (the night's Kola at the team's place), a tournament Poredak · Kolo 1 ….
// The Kolo being played has the red dot and is open first; "Vaše mjesto" sits on top of a standings list while it
// scrolls (the canvas's floating card). The pills switch on a tap or a swipe across the panel: the canvas's
// animations were previews (answer 5). As on the canvas: small pills, no Kolo heading over the tables (the pill names
// it), the player's own table is the cream card without a pill (user 7.12.), and the standings are one line a team
// (Standings below).
// The data comes in again as on Dnevni poredak and Poredak i rezultati (every 30 s while played); a tournament's is
// Početna's own read, which its blue box reads too.

// openTable: Početna's read of the player's table (the one its tick reads again, #85), for Započni / Nastavi igru on it
export function LeagueLivePanel({league, night, openTable}: {league: MyLeague; night: string; openTable: OpenTable | null}) {
  const slot = league.slots?.[night] ?? null;
  const daily = useDailyData(league.league_id, night, slot);
  const season = useLeagueStandings(league.league_id);
  const game = useStartGame({scope: "league"});
  const mine = [league.team_name];
  // Treseta: each team's conference dot, as on Ukupni and Dnevni poredak
  const conferences = useConferences(league.league_id);

  const nightTables = (daily.data?.rounds ?? []).filter((r) => slot == null || r.location_slot === slot);
  const kola = placeKola(nightTables, null);
  const live = (n: number) => nightTables.some((r) => r.round_number === n && r.active);
  // -1 Ukupni, 0 Dnevni, n Kolo n: the Kolo being played first, as Dnevni poredak opens on it
  const [picked, setPicked] = useState<number | null>(null);
  const tab = picked ?? openPill(kola, live, -1);

  // a pill is the night's Kolo at the team's place (Kolo 1, 2 …, as the blue box's "Kolo 2/3"), not the season's
  // round number it carries
  const items = [{key: -1, label: "Ukupni poredak"}, {key: 0, label: "Dnevni poredak"}, ...kola.map((n) => ({key: n, label: kolaLabel(kola, n), live: live(n)}))];
  const swipeProps = useSwipe(items, tab, setPicked);
  const rows = tab > 0 ? mineFirst(toTableRows(nightTables.filter((r) => r.round_number === tab), mine, conferences.of)) : [];
  const target = (t: TableRow): TableTarget => {
    const cue = tableCue(openTable, t);
    return cue ? {cue, onClick: game.start, quiet: true} : {href: `/league/${league.league_id}/daily-standings/table/${t.id}`};
  };

  let body: React.ReactNode;
  if (tab === -1) body = <Standings label="Ukupni poredak" trophies rows={season.standings ? toStandingsRows(season.standings, {myTeamNames: mine, conferenceOf: conferences.of}) : null} error={season.error} onRetry={season.reload} />;
  else if (tab === 0) body = <Standings label="Dnevni poredak" rows={daily.data ? toStandingsRows(daily.data.standings, {myTeamNames: mine, conferenceOf: conferences.of}) : null} error={daily.error} onRetry={daily.reload} />;
  else
    body = (
      <>
        {game.error && <ErrorNote>{game.error}</ErrorNote>}
        <PhoneRoundTables title={kolaLabel(kola, tab)} heading={false} still rows={rows} tableTarget={target} teamHref={(id) => `/teams/${id}`} />
      </>
    );

  return (
    <Box component="section" aria-label="Liga" sx={{flex: "none", display: "flex", flexDirection: "column", gap: "12px", mt: "4px"}}>
      <PillTabs<number> items={items} value={tab} onChange={setPicked} label="Poredak i kola" idPrefix="pocetna-liga" size="small" />
      <Box {...tabPanelProps("pocetna-liga", tab)} {...swipeProps} sx={{display: "flex", flexDirection: "column", gap: "10px"}}>
        {body}
      </Box>
    </Box>
  );
}

// results: the tournament's Poredak i rezultati as Početna reads it (once for the blue box and this panel, again on
// Početna's 30 s tick while it is played)
export function TournamentLivePanel({results, openTable}: {results: ReturnType<typeof useTournamentResults>; openTable: OpenTable | null}) {
  const {results: r, error, reload} = results;
  const game = useStartGame({scope: "tournament"});
  const kolos = (r?.kolos ?? []).filter((k) => k.published);
  const [picked, setPicked] = useState<number | null>(null);
  const tab = picked ?? openPill(kolos.map((k) => k.number), (n) => n === r?.live_kolo, 0);
  const myTeam = r?.my_team_id ?? null;

  const items = [{key: 0, label: "Poredak"}, ...kolos.map((k) => ({key: k.number, label: `Kolo ${k.number}`, live: k.number === r?.live_kolo}))];
  const swipeProps = useSwipe(items, tab, setPicked);
  const kolo = kolos.find((k) => k.number === tab);
  const rows: TableRow[] = kolo ? mineFirst(toTableRows(kolo.tables).map((t) => ({...t, mine: myTeam != null && (t.teamAId === myTeam || t.teamBId === myTeam)}))) : [];
  const target = (t: TableRow): TableTarget => {
    const cue = tableCue(openTable, t);
    return cue ? {cue, onClick: game.start, quiet: true} : {href: `/turniri/${r?.id}/stol/${t.id}`};
  };

  return (
    <Box component="section" aria-label="Turnir" sx={{flex: "none", display: "flex", flexDirection: "column", gap: "12px", mt: "4px"}}>
      <PillTabs<number> items={items} value={tab} onChange={setPicked} label="Poredak i kola" idPrefix="pocetna-turnir" size="small" />
      <Box {...tabPanelProps("pocetna-turnir", tab)} {...swipeProps} sx={{display: "flex", flexDirection: "column", gap: "10px"}}>
        {tab === 0 || !kolo ? (
          <Standings label="Poredak turnira" rows={r ? toStandingsRows(r.standings, {highlightTeamId: myTeam}) : null} error={error} onRetry={reload} />
        ) : (
          <>
            {game.error && <ErrorNote>{game.error}</ErrorNote>}
            <PhoneRoundTables title={`Kolo ${tab}`} heading={false} still rows={rows} tableTarget={target} teamHref={(tid) => `/teams/${tid}`} />
          </>
        )}
      </Box>
    </Box>
  );
}

// A swipe across the panel opens the pill next to the open one (swipeTo)
function useSwipe(items: {key: number}[], tab: number, open: (k: number) => void) {
  // where the touch started; a ref, so a refresh between the touch's start and end doesn't lose it
  const from = useRef<{x: number; y: number} | null>(null);
  return {
    onTouchStart: (e: React.TouchEvent) => {
      const t = e.touches[0];
      from.current = t ? {x: t.clientX, y: t.clientY} : null;
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const t = e.changedTouches[0];
      const start = from.current;
      from.current = null;
      if (!start || !t) return;
      const to = swipeTo(
        items.map((it) => it.key),
        tab,
        t.clientX - start.x,
        t.clientY - start.y
      );
      if (to != null) open(to);
    },
  };
}

// A standings list as the canvas draws it (PocS3cU, PocS3bF): one line a team, the place (the top three in medal
// colours, or as trophies on Ukupni poredak: trophies), the team's photo or initials, its name, the point
// difference and the points; no column labels. "Vaše mjesto" floats on top while the list scrolls: the player's
// team's line in cream with the navy bar.
function Standings({label, rows, error, onRetry, trophies = false}: {label: string; rows: StandingsRow[] | null; error: string | null; onRetry: () => void; trophies?: boolean}) {
  if (!rows) {
    return error ? (
      <ErrorNote onRetry={onRetry}>{error}</ErrorNote>
    ) : (
      <Card>
        <LoadingRows rows={6} />
      </Card>
    );
  }
  if (rows.length === 0) {
    return (
      <Card>
        <EmptyState>Poredak će biti ovdje od prvog kola.</EmptyState>
      </Card>
    );
  }
  const mine = rows.find((r) => r.highlight) ?? null;
  const played = rows.some((r) => r.played > 0);
  return (
    <>
      {mine && (
        <Box
          component="section"
          aria-label="Vaše mjesto"
          sx={{position: "sticky", top: "calc(8px + env(safe-area-inset-top))", zIndex: 4, flex: "none", borderRadius: "16px", overflow: "hidden", background: color.cream2, boxShadow: shadow.floatingRow}}
        >
          <Line r={mine} own medal={false} trophy={false} />
        </Box>
      )}
      <Card component="ol" aria-label={label} sx={{p: 0, m: 0, listStyle: "none", overflow: "hidden"}}>
        {rows.map((r) => {
          const mark = placeMark(r.rank, played, trophies);
          return (
            <Box component="li" key={r.key} sx={{"& + &": {borderTop: `1px solid ${tint.navy[8]}`}}}>
              <Line r={r} own={false} medal={mark === "medal"} trophy={mark === "trophy"} />
            </Box>
          );
        })}
      </Card>
    </>
  );
}

// One team's line: the team's page when it has one
function Line({r, own, medal, trophy}: {r: StandingsRow; own: boolean; medal: boolean; trophy: boolean}) {
  const href = standingsTeamHref(r);
  const mineRow = own || r.highlight;
  return (
    <Box
      component={href ? TransitionLink : "div"}
      href={href ?? undefined}
      sx={{
        height: 48,
        display: "grid",
        gridTemplateColumns: "58px minmax(0,1fr) 52px 30px",
        alignItems: "center",
        gap: "10px",
        p: "0 16px 0 12px",
        color: color.ink,
        textDecoration: "none",
        WebkitTapHighlightColor: "transparent",
        ...(mineRow && {background: color.cream2, boxShadow: shadow.mineBar}),
        "&:active": {background: mineRow ? color.cream2 : tint.navy[4]},
      }}
    >
      <Box component="span" sx={{display: "flex", alignItems: "center", gap: "8px"}}>
        {trophy ? (
          <Box component="span" role="img" aria-label={`${r.rank}. mjesto`} sx={{width: 22, display: "flex", justifyContent: "center", color: color.medal[r.rank - 1], "& svg": {fontSize: 22}}}>
            <EmojiEventsRoundedIcon />
          </Box>
        ) : (
          <Box
            component="span"
            // the canvas (PocS3cU): a medal's colour, navy on the player's own line, muted from 4th on
            sx={{width: 22, display: "flex", justifyContent: "center", fontFamily: font.display, fontSize: 17, fontWeight: 800, letterSpacing: "-.02em", color: medal ? color.medal[r.rank - 1] : mineRow ? color.navy : color.muted, fontVariantNumeric: "tabular-nums"}}
          >
            {r.rank}
          </Box>
        )}
        <InitialsAvatar name={r.name} src={r.photo} size={28} variant="paper" sx={{fontSize: 11, boxShadow: `inset 0 0 0 1px ${tint.navy[12]}`}} />
      </Box>
      {/* Treseta: the team's conference dot after its name, as Ukupni and Dnevni poredak have it; the name in three steps (FitText) */}
      <TeamLabel name={r.name} conference={r.conference} sx={{fontSize: 15, fontWeight: own ? 800 : 700, minWidth: 0}} fit />
      <Box component="span" sx={{textAlign: "right", fontSize: 14, fontWeight: 700, color: color.navy, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap"}}>
        {r.diff}
      </Box>
      <Box component="span" sx={{textAlign: "right", fontFamily: font.display, fontSize: 20, fontWeight: 800, fontVariantNumeric: "tabular-nums"}}>
        {r.points}
      </Box>
    </Box>
  );
}
