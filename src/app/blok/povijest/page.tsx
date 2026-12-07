"use client";

import {getBlokHistoryAPI} from "@/app/_fetchers/blok";
import type {BlokHistoryGame} from "@/app/_interfaces/blok";
import {forSide} from "@/app/_lib/blok/rules";
import {historyItems, settingsLabel, shortDate} from "@/app/_lib/blok/view";
import {matchesQuery} from "@/app/_lib/ui/text";
import {TransitionLink} from "@/app/_lib/viewTransitions";
import {color, shadow} from "@/app/_styles/tokens";
import {SidePair, TallyNumbers} from "@/app/_ui/blok/BlokParts";
import {useRead} from "@/app/_ui/blok/data";
import {BlokSubPage, SectionTitle} from "@/app/_ui/blok/Settings";
import {ChipButton, EmptyState, ErrorNote, LoadingRows, rowFocus, SearchInput} from "@/app/_ui/sp";
import {Box} from "@mui/material";
import React, {useState} from "react";

// Povijest (canvas BlokPovijest, note b3): only team partije (Mi · Vi isn't kept), searched by the opponent, chips for
// the player's teams, by month newest first, each with its score, settings and the serija's tally after it; a new
// serija is a divider. A row opens the partija's win screen as it was when it ended, with Nova partija and Nova serija
// (DECISIONS 125; not the public result page, which is for others). Needs a login.
export default function BlokHistoryPage() {
  const {data, error, reload} = useRead(getBlokHistoryAPI, []);
  const [query, setQuery] = useState("");
  const [team, setTeam] = useState<number | null>(null);

  // the player's own teams, for the chips
  const myTeams = new Map<number, string>();
  for (const g of data ?? []) {
    const own = g.sides[g.viewerSide - 1];
    if (own.teamId != null) myTeams.set(own.teamId, own.name);
  }
  const shown = (data ?? []).filter((g) => {
    const [own, other] = forSide(g.sides, g.viewerSide);
    return (team == null || own.teamId === team) && matchesQuery(other.name, query);
  });
  const items = historyItems(shown);

  return (
    <BlokSubPage title="Povijest" gap={12}>
      <SearchInput variant="white" height={48} placeholder="Traži protivnika" aria-label="Traži protivnika" value={query} onChange={(e) => setQuery(e.target.value)} onClear={() => setQuery("")} />
      {myTeams.size > 1 && (
        <Box role="group" aria-label="Moje ekipe" sx={{display: "flex", gap: "8px", flexWrap: "wrap"}}>
          <ChipButton aria-pressed={team == null} onClick={() => setTeam(null)} sx={team == null ? {background: color.navy, color: color.white} : undefined}>
            Sve
          </ChipButton>
          {Array.from(myTeams).map(([id, name]) => (
            <ChipButton key={id} aria-pressed={team === id} onClick={() => setTeam(id)} sx={team === id ? {background: color.navy, color: color.white} : undefined}>
              {name}
            </ChipButton>
          ))}
        </Box>
      )}
      {error ? (
        <ErrorNote onRetry={reload}>{error}</ErrorNote>
      ) : !data ? (
        <LoadingRows rows={5} height={72} />
      ) : items.length === 0 ? (
        <EmptyState>{data.length === 0 ? "Još nema odigranih partija tvojih ekipa." : "Nijedna partija ne odgovara traženju."}</EmptyState>
      ) : (
        <Box sx={{display: "flex", flexDirection: "column", gap: "12px"}}>
          {items.map((it, i) =>
            it.kind === "month" ? (
              <SectionTitle key={`m${i}`}>{it.label}</SectionTitle>
            ) : it.kind === "newSeries" ? (
              <Box key={it.key} role="separator" aria-label="Nova serija" sx={{display: "flex", alignItems: "center", gap: "10px", fontSize: 12, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: color.faint, "&::before, &::after": {content: '""', flex: 1, height: "1px", background: color.line}}}>
                Nova serija
              </Box>
            ) : (
              <HistoryRow key={it.game.id} g={it.game} />
            )
          )}
        </Box>
      )}
    </BlokSubPage>
  );
}

function HistoryRow({g}: {g: BlokHistoryGame}) {
  const sides = forSide(g.sides, g.viewerSide);
  const tally = forSide(g.tallyAfter, g.viewerSide);
  const score = forSide(g.score, g.viewerSide);
  return (
    <Box
      component={TransitionLink}
      href={`/blok/partija/${g.id}`}
      aria-label={`${sides[0].name} · ${sides[1].name}, ${score[0]} : ${score[1]}, serija ${tally[0]} : ${tally[1]}`}
      sx={{background: color.white, borderRadius: "20px", boxShadow: shadow.card, display: "flex", alignItems: "center", gap: "12px", p: "14px 16px", textDecoration: "none", color: color.ink, "&:focus-visible": rowFocus}}
    >
      <SidePair sides={sides} />
      <Box component="span" sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px"}}>
        <Box component="strong" sx={{fontSize: 16, lineHeight: 1.25, overflowWrap: "anywhere"}}>
          {sides[0].name} · {sides[1].name}
        </Box>
        <Box component="span" sx={{fontSize: 13, color: color.muted}}>
          {shortDate(new Date(g.finishedAt))} · {settingsLabel(g.target, g.declarations)} · {score[0]} : {score[1]}
        </Box>
      </Box>
      <TallyNumbers tally={tally} />
    </Box>
  );
}
