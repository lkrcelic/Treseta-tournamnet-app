"use client";

import type {BlokGameView} from "@/app/_interfaces/blok";
import {TransitionLink} from "@/app/_lib/viewTransitions";
import {color, shadow, teamTint, tint} from "@/app/_styles/tokens";
import {buttonBase, ErrorNote, IconCircleButton, Screen, Segmented, SolidButton, visuallyHidden} from "@/app/_ui/sp";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import IosShareRoundedIcon from "@mui/icons-material/IosShareRounded";
import {Box} from "@mui/material";
import React, {useMemo, useState} from "react";
import {Cup, resultOf, ResultSides, ResultStats, type ResultTab} from "./Result";
import {BlokShareSheet} from "./Share";

// The win screen of a finished partija (canvas BlokKraj, BlokKrajCrveni, BlokKrajUkupno, BlokSpMiViKraj; the buttons
// as canvas Scorepad P2.2): Gotovo (×) and Podijeli as round buttons in the top corners, the cup in the winner's
// colour, Ova partija · Ukupno (the serija's tally, grey when level), the stats, and at the bottom Nova serija and
// Nova partija (the same serija), equally wide, so every action stays on a short phone screen. Završi partiju, Blok's
// serija row and Povijest all open it (DECISIONS 125).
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
    <Screen gap={14} sx={{position: "relative", background: `linear-gradient(to bottom, ${wash}, ${color.paper} 340px)`, pt: "calc(34px + env(safe-area-inset-top))"}}>
      <Box
        component={TransitionLink}
        href="/blok"
        aria-label="Gotovo"
        title="Gotovo"
        sx={{...corner, left: 16, background: color.white, color: color.navy, boxShadow: shadow.raised, "& svg": {fontSize: 24}}}
      >
        <CloseRoundedIcon aria-hidden />
      </Box>
      <IconCircleButton label="Podijeli" size={44} onClick={() => setSharing(true)} sx={{...corner, right: 16}}>
        <IosShareRoundedIcon aria-hidden />
      </IconCircleButton>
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
      <Box sx={{flex: 1}} />
      {error && <ErrorNote>{error}</ErrorNote>}
      {/* stuck to the bottom of a short screen, so both stay in reach while the stats scroll under them */}
      <Box
        sx={{
          position: "sticky",
          bottom: 0,
          zIndex: 1,
          mx: "-20px",
          mb: "calc(-24px - env(safe-area-inset-bottom))",
          px: "20px",
          pt: "16px",
          pb: "calc(16px + env(safe-area-inset-bottom))",
          background: `linear-gradient(to bottom, transparent, ${color.paper} 16px)`,
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: "12px",
          flex: "none",
        }}
      >
        <Box
          component={TransitionLink}
          href={newSeriesHref}
          sx={{...buttonBase, height: 56, borderRadius: "16px", border: `2px solid ${color.navy}`, color: color.navy, fontSize: 17, fontWeight: 600, textDecoration: "none", display: "flex", alignItems: "center", justifyContent: "center"}}
        >
          Nova serija
        </Box>
        <SolidButton onClick={onNewGame} loading={newGameBusy}>
          Nova partija
        </SolidButton>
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

// a round button in a top corner of the win screen, beside the cup
const corner = {position: "absolute", top: "calc(16px + env(safe-area-inset-top))", zIndex: 1, width: 44, height: 44, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center"} as const;
