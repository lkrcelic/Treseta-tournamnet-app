"use client";

import type {BlokGameView} from "@/app/_interfaces/blok";
import {TransitionLink} from "@/app/_lib/viewTransitions";
import {color, shadow, teamTint, tint} from "@/app/_styles/tokens";
import {buttonBase, ErrorNote, PrimaryButton, Screen, Segmented, tabular, visuallyHidden} from "@/app/_ui/sp";
import IosShareRoundedIcon from "@mui/icons-material/IosShareRounded";
import PlayArrowRoundedIcon from "@mui/icons-material/PlayArrowRounded";
import {Box} from "@mui/material";
import React, {useMemo, useState} from "react";
import {Cup, resultOf, ResultSides, ResultStats, type ResultTab} from "./Result";
import {BlokShareSheet} from "./Share";

// The win screen of a finished partija (canvas BlokKraj, BlokKrajCrveni, BlokKrajUkupno, BlokSpMiViKraj): the cup in
// the winner's colour, Ova partija · Ukupno (the serija's tally, grey when level), the stats, then Nova partija (the
// same serija), Nova serija 0 : 0, Podijeli and Gotovo. Završi partiju, Blok's serija row and Povijest all open it
// (DECISIONS 125).
export function BlokWinScreen({
  view,
  onNewGame,
  newGameBusy,
  error,
  newSeriesHref,
}: {
  view: BlokGameView;
  onNewGame: () => void;
  newGameBusy: boolean;
  error: string | null;
  newSeriesHref: string;
}) {
  const [tab, setTab] = useState<ResultTab>("partija");
  const [sharing, setSharing] = useState(false);
  // the same data while view and tab stay, so Podijeli draws its picture once
  const data = useMemo(() => resultOf(view, tab), [view, tab]);
  const wash = data.leader == null ? tint.navy[8] : teamTint[data.leader];

  return (
    <Screen gap={14} sx={{background: `linear-gradient(to bottom, ${wash}, ${color.paper} 340px)`, pt: "calc(34px + env(safe-area-inset-top))"}}>
      <Box sx={{display: "flex", flexDirection: "column", alignItems: "center", gap: "10px"}}>
        <Cup leader={data.leader} />
        {/* the canvas has no words over the cup; the page's heading is for screen readers */}
        <Box component="h1" sx={visuallyHidden}>
          {view.winner == null ? "Partija" : `Pobjeda, ${data.names[view.winner === view.series.viewerSide ? 0 : 1]}!`}
        </Box>
        <Box component="span" sx={{fontSize: 12, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: color.muted}}>
          {data.settings}
        </Box>
        <Segmented<ResultTab>
          variant="solid"
          size={40}
          label="Rezultat"
          value={tab}
          onChange={setTab}
          items={[
            {key: "partija", label: "Ova partija"},
            {key: "ukupno", label: "Ukupno"},
          ]}
          sx={{alignSelf: "center"}}
        />
      </Box>
      <Box role="tabpanel" aria-label={data.statsTitle} sx={{display: "flex", flexDirection: "column", gap: "12px"}}>
        <ResultSides data={data} />
        <ResultStats data={data} />
      </Box>
      {error && <ErrorNote>{error}</ErrorNote>}
      <PrimaryButton icon={<PlayArrowRoundedIcon />} onClick={onNewGame} loading={newGameBusy}>
        Nova partija
      </PrimaryButton>
      <Box sx={{display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px"}}>
        <Box
          component={TransitionLink}
          href={newSeriesHref}
          sx={{height: 56, borderRadius: "18px", background: color.white, boxShadow: shadow.card, color: color.ink, textDecoration: "none", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", lineHeight: 1.15}}
        >
          <Box component="span" sx={{fontSize: 16, fontWeight: 700}}>
            Nova serija
          </Box>
          <Box component="span" sx={{fontSize: 12, color: color.muted, ...tabular}}>
            0 : 0
          </Box>
        </Box>
        <Box
          component="button"
          type="button"
          onClick={() => setSharing(true)}
          sx={{...buttonBase, height: 56, borderRadius: "18px", background: color.white, boxShadow: shadow.card, color: color.ink, fontSize: 16, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", "& svg": {fontSize: 20}}}
        >
          <IosShareRoundedIcon aria-hidden />
          Podijeli
        </Box>
      </Box>
      <Box component={TransitionLink} href="/blok" sx={{alignSelf: "center", minHeight: 40, display: "flex", alignItems: "center", fontSize: 15, fontWeight: 600, color: color.navy}}>
        Gotovo
      </Box>
      <BlokShareSheet
        open={sharing}
        onClose={() => setSharing(false)}
        data={data}
        lastPlayedAt={view.finishedAt ?? new Date().toISOString()}
        link={tab === "partija" ? (view.publicId ? `/blok/r/${view.publicId}` : null) : view.series.publicId ? `/blok/u/${view.series.publicId}` : null}
      />
    </Screen>
  );
}
