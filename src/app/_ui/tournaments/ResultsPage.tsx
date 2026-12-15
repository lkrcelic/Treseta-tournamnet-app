"use client";

import useEvery from "@/app/_hooks/useEvery";
import useNavStack from "@/app/_hooks/useNavStack";
import useOpenTable from "@/app/_hooks/useOpenTable";
import useStartGame from "@/app/_hooks/useStartGame";
import {useTournamentResults} from "@/app/_hooks/useTournaments";
import {splitPodium, standingsTeamHref, toStandingsRows} from "@/app/_lib/ui/standings";
import {TableRow, toTableRows} from "@/app/_lib/ui/tables";
import {glavnaLine, GLAVNA_PILL, homeOpenPill, homePills, koloTitle, repasazLine, REPASAZ_PILL} from "@/app/_lib/ui/tournamentStageUi";
import {replaceAddress} from "@/app/_lib/viewTransitions";
import useAuthStore from "@/app/_store/authStore";
import {color} from "@/app/_styles/tokens";
import {PhoneRoundTables, TableTarget} from "@/app/league/[leagueId]/daily-standings/ui/RoundTables";
import {Card, Display, EmptyState, ErrorNote, LoadingRows, PillTabs, ScrollArea, ScrollCard, StandingsRows, tabPanelProps, PlayerPageTop} from "@/app/_ui/sp";
import {Box} from "@mui/material";
import {useSearchParams} from "next/navigation";
import React, {useState} from "react";
import PlayerFrame from "./PlayerFrame";

// Poredak i rezultati (Claude Design "Natjecanja" G2, G3, G5; the league's Dnevni poredak pattern): the chips Poredak ·
// Kolo 1 … (the published Kolos; the one being played with the red dot), the standings with the viewer's team marked
// and a red place for a team playing now, and a Kolo's tables, the viewer's first. A table opens its Pregled stola,
// or for the player's own table still to be played the game. ?kolo= keeps the chip in the address (?repasaz=1 Repasaž).
// Švicarac + playoff while it is played (FP1, FP2, DECISIONS 170): Glavna and Repasaž with their lines in place of
// Poredak, opening the one the player's team is in, and the Kolos by their names; once it is over the final standings.
// Public.
export default function ResultsPage({id}: {id: number}) {
  const signedIn = useAuthStore((s) => s.user != null);
  const params = useSearchParams();
  const asked = Number(params.get("kolo"));
  // null: nothing picked, the page opens its default
  const [tab, setTab] = useState<number | null>(Number.isInteger(asked) && asked > 0 ? asked : params.get("repasaz") ? REPASAZ_PILL : null);
  const {results: r, error, notFound, reload, refresh} = useTournamentResults(id);
  const {table: openTable, reload: reloadTable} = useOpenTable("tournament");
  const game = useStartGame({scope: "tournament"});
  // while it is played the results come in again every 30 s, and the player's table with them on the same tick (#85)
  useEvery(r?.phase === "active" ? 30_000 : undefined, () => {
    refresh();
    reloadTable();
  });

  const pick = (k: number) => {
    setTab(k);
    replaceAddress(`/turniri/${id}/poredak${k > 0 ? `?kolo=${k}` : k === REPASAZ_PILL ? "?repasaz=1" : ""}`);
  };
  const kolos = (r?.kolos ?? []).filter((k) => k.published);
  const finished = r?.phase === "finished";
  // the stage's standings while it is played; after the end Poredak is the final standings (§11 D)
  const stage = r?.stage && !finished ? r.stage : null;
  const numbers = kolos.map((k) => k.number);
  const fallback = stage ? homeOpenPill(stage, [], null, r?.my_team_id ?? null) : 0;
  const valid = (k: number | null): k is number => k === GLAVNA_PILL || (k === REPASAZ_PILL && !!stage?.repechage) || (k != null && numbers.includes(k));
  const shown = valid(tab) ? tab : fallback;
  const tabs = stage
    ? homePills(stage, numbers, r?.live_kolo ?? null)
    : [{key: 0, label: "Poredak"}, ...kolos.map((k) => ({key: k.number, label: k.name ?? `Kolo ${k.number}`, live: k.number === r?.live_kolo}))];
  const title = shown > 0 ? koloTitle(r?.stage, shown) : shown === REPASAZ_PILL ? "Repasaž" : stage?.repechage ? "Glavna" : "Poredak";
  const nav = useNavStack(r ? title : null, `/turniri/${id}`);

  const highlight = {highlightTeamId: r?.my_team_id ?? null};
  const standings = toStandingsRows(stage ? (shown === REPASAZ_PILL ? stage.repasaz : stage.glavna) : r?.standings, highlight);
  const lineOf = stage && (shown === REPASAZ_PILL ? repasazLine(stage) : glavnaLine(stage));
  const lines = lineOf ? [lineOf] : [];
  const {podium, rest} = splitPodium(standings);
  const kolo = kolos.find((k) => k.number === shown);
  const myTeam = r?.my_team_id ?? null;
  const rows: TableRow[] = kolo
    ? toTableRows(kolo.tables)
        .map((t) => ({...t, mine: myTeam != null && (t.teamAId === myTeam || t.teamBId === myTeam)}))
        .sort((a, b) => Number(b.mine) - Number(a.mine) || a.table - b.table)
    : [];
  const target = (t: TableRow): TableTarget =>
    openTable?.roundId === t.id && !t.done ? {cue: t.started ? "Nastavi igru" : "Započni igru", onClick: game.start} : {href: `/turniri/${id}/stol/${t.id}`};

  return (
    <PlayerFrame fill>
      <PlayerPageTop kind="Turnir" nav={nav} />
      {notFound ? (
        <Card>
          <EmptyState>Ovaj turnir ne postoji.</EmptyState>
        </Card>
      ) : error && !r ? (
        <ErrorNote onRetry={reload}>{error}</ErrorNote>
      ) : !r ? (
        <ScrollCard>
          <LoadingRows rows={8} />
        </ScrollCard>
      ) : (
        <>
          <Box component="header" sx={{display: "flex", flexDirection: "column", gap: "4px", px: "4px"}}>
            <Box component="span" sx={{fontSize: 13, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase", color: color.muted}}>
              {r.name}
            </Box>
            <Display size={34} sx={{lineHeight: 1}}>
              {title}
            </Display>
            {shown <= 0 && (
              <Box component="span" sx={{fontSize: 14, color: color.ink2}}>
                {r.phase === "upcoming" ? "Turnir još nije počeo" : finished ? "Konačni poredak" : `Nakon ${r.completed_kolos} od ${r.kolo_count} kola`}
              </Box>
            )}
          </Box>
          {tabs.length > 1 && <PillTabs items={tabs} value={shown} onChange={pick} label="Prikaz" idPrefix="turnir" />}
          <Box {...tabPanelProps("turnir", shown)} sx={{flex: 1, minHeight: 0, display: "flex", flexDirection: "column", gap: "12px"}}>
            {shown <= 0 ? (
              <ScrollCard aria-label={stage ? title : "Poredak turnira"}>
                {standings.length === 0 ? (
                  <EmptyState>
                    {r.phase === "upcoming" ? "Ekipe koje potvrde dolazak bit će ovdje." : shown === REPASAZ_PILL ? "U Repasažu još nema ekipa." : "Poredak će biti ovdje od prvog kola."}
                  </EmptyState>
                ) : (
                  <StandingsRows
                    rows={finished && podium.length ? rest : standings}
                    podium={finished && podium.length ? podium : undefined}
                    head
                    rowHref={signedIn ? standingsTeamHref : undefined}
                    lines={lines}
                  />
                )}
              </ScrollCard>
            ) : (
              <ScrollArea bleed sx={{gap: "10px"}}>
                {game.error && <ErrorNote>{game.error}</ErrorNote>}
                <PhoneRoundTables title={title} rows={rows} tableTarget={signedIn ? target : undefined} teamHref={signedIn ? (tid) => `/teams/${tid}` : undefined} />
              </ScrollArea>
            )}
          </Box>
        </>
      )}
    </PlayerFrame>
  );
}
