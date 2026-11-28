"use client";

import type {OpenTable} from "@/app/_hooks/useOpenTable";
import useStartGame from "@/app/_hooks/useStartGame";
import {useDailyData, useLeagueStandings} from "@/app/_hooks/useStandings";
import {useTournamentResults} from "@/app/_hooks/useTournaments";
import useEvery from "@/app/_hooks/useEvery";
import useConferences from "@/app/_hooks/useConferences";
import type {MyLeague} from "@/app/_interfaces/burza";
import {splitPodium, standingsTeamHref, toStandingsRows, type StandingsRow} from "@/app/_lib/ui/standings";
import {toTableRows, type TableRow} from "@/app/_lib/ui/tables";
import {mineFirst, openPill, placeKola, tableCue} from "@/app/_lib/ui/livePanel";
import {color, shadow} from "@/app/_styles/tokens";
import {Card, EmptyState, ErrorNote, LoadingRows, PillTabs, StandingsRows, tabPanelProps} from "@/app/_ui/sp";
import {PhoneRoundTables, type TableTarget} from "@/app/league/[leagueId]/daily-standings/ui/RoundTables";
import {Box} from "@mui/material";
import React, {useState} from "react";

// Status 3 of Početna, under the blue box ("Belatronika — navigacija" PocS3cU, PocS3cK7, PocS3bF, PocS3bKoloA2;
// REDESIGN_PLAN.md package 2b): the competition's standings and Kola in place, chosen with pills. A league night has
// Ukupni poredak · Dnevni poredak · Kolo 1 … (the night's Kola at the team's place), a tournament Poredak · Kolo 1 ….
// The Kolo being played has the red dot and is open first; "Vaše mjesto" sits on top of a standings list while it
// scrolls (the canvas's floating card). The pills switch on a tap: the canvas's animations were previews (answer 5).
// The data comes in again as on Dnevni poredak and Poredak i rezultati (every 30 s while played).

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

  const items = [{key: -1, label: "Ukupni poredak"}, {key: 0, label: "Dnevni poredak"}, ...kola.map((n) => ({key: n, label: `Kolo ${n}`, live: live(n)}))];
  const rows = tab > 0 ? mineFirst(toTableRows(nightTables.filter((r) => r.round_number === tab), mine, conferences.of)) : [];
  const target = (t: TableRow): TableTarget => {
    const cue = tableCue(openTable, t);
    return cue ? {cue, onClick: game.start} : {href: `/league/${league.league_id}/daily-standings/table/${t.id}`};
  };

  let body: React.ReactNode;
  if (tab === -1) body = <Standings label="Ukupni poredak" rows={season.standings ? toStandingsRows(season.standings, {myTeamNames: mine, conferenceOf: conferences.of}) : null} error={season.error} onRetry={season.reload} />;
  else if (tab === 0) body = <Standings label="Dnevni poredak" rows={daily.data ? toStandingsRows(daily.data.standings, {myTeamNames: mine, conferenceOf: conferences.of}) : null} error={daily.error} onRetry={daily.reload} />;
  else
    body = (
      <>
        {game.error && <ErrorNote>{game.error}</ErrorNote>}
        <PhoneRoundTables title={`Kolo ${tab}`} rows={rows} tableTarget={target} teamHref={(id) => `/teams/${id}`} />
      </>
    );

  return (
    <Box component="section" aria-label="Liga" sx={{flex: "none", display: "flex", flexDirection: "column", gap: "12px", mt: "4px"}}>
      <PillTabs<number> items={items} value={tab} onChange={setPicked} label="Poredak i kola" idPrefix="pocetna-liga" />
      <Box {...tabPanelProps("pocetna-liga", tab)} sx={{display: "flex", flexDirection: "column", gap: "10px"}}>
        {body}
      </Box>
    </Box>
  );
}

export function TournamentLivePanel({id, openTable}: {id: number; openTable: OpenTable | null}) {
  const {results: r, error, reload, refresh} = useTournamentResults(id);
  const game = useStartGame({scope: "tournament"});
  useEvery(r?.phase === "active" ? 30_000 : undefined, refresh);
  const kolos = (r?.kolos ?? []).filter((k) => k.published);
  const [picked, setPicked] = useState<number | null>(null);
  const tab = picked ?? openPill(kolos.map((k) => k.number), (n) => n === r?.live_kolo, 0);
  const myTeam = r?.my_team_id ?? null;

  const items = [{key: 0, label: "Poredak"}, ...kolos.map((k) => ({key: k.number, label: `Kolo ${k.number}`, live: k.number === r?.live_kolo}))];
  const kolo = kolos.find((k) => k.number === tab);
  const rows: TableRow[] = kolo ? mineFirst(toTableRows(kolo.tables).map((t) => ({...t, mine: myTeam != null && (t.teamAId === myTeam || t.teamBId === myTeam)}))) : [];
  const target = (t: TableRow): TableTarget => {
    const cue = tableCue(openTable, t);
    return cue ? {cue, onClick: game.start} : {href: `/turniri/${id}/stol/${t.id}`};
  };

  return (
    <Box component="section" aria-label="Turnir" sx={{flex: "none", display: "flex", flexDirection: "column", gap: "12px", mt: "4px"}}>
      <PillTabs<number> items={items} value={tab} onChange={setPicked} label="Poredak i kola" idPrefix="pocetna-turnir" />
      <Box {...tabPanelProps("pocetna-turnir", tab)} sx={{display: "flex", flexDirection: "column", gap: "10px"}}>
        {tab === 0 || !kolo ? (
          <Standings label="Poredak turnira" rows={r ? toStandingsRows(r.standings, {highlightTeamId: myTeam}) : null} error={error} onRetry={reload} />
        ) : (
          <>
            {game.error && <ErrorNote>{game.error}</ErrorNote>}
            <PhoneRoundTables title={`Kolo ${tab}`} rows={rows} tableTarget={target} teamHref={(tid) => `/teams/${tid}`} />
          </>
        )}
      </Box>
    </Box>
  );
}

// A standings list with the top three as trophies (as Ukupni poredak's podium) and, while it scrolls, "Vaše mjesto" on
// top: the player's team's row (PocS3bF)
function Standings({label, rows, error, onRetry}: {label: string; rows: StandingsRow[] | null; error: string | null; onRetry: () => void}) {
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
  const {podium, rest} = splitPodium(rows);
  return (
    <>
      {mine && (
        <Card component="section" aria-label="Vaše mjesto" sx={{position: "sticky", top: "calc(8px + env(safe-area-inset-top))", zIndex: 4, p: 0, overflow: "hidden", boxShadow: shadow.cardHover, outline: `2px solid ${color.navy}`}}>
          <StandingsRows rows={[mine]} rowHref={standingsTeamHref} />
        </Card>
      )}
      <Card aria-label={label} sx={{p: 0, overflow: "hidden"}}>
        <StandingsRows rows={podium.length ? rest : rows} podium={podium.length ? podium : undefined} head rowHref={standingsTeamHref} />
      </Card>
    </>
  );
}
