"use client";

import {getBlokSeriesAPI, getSayingTodayAPI} from "@/app/_fetchers/blok";
import type {BlokSeriesRow, SayingView} from "@/app/_interfaces/blok";
import {bySeriesPlayed, continueHref, latestOpen, seriesHref} from "@/app/_lib/blok/view";
import {TransitionLink} from "@/app/_lib/viewTransitions";
import useGuestSheet from "@/app/_store/guestSheetStore";
import {color, font, shadow} from "@/app/_styles/tokens";
import {ChoiceCard, MiViMark, NotRatedNote, OpenGameCard, SayingCard, ScoreSheetDrawing, SeriesRowCard} from "@/app/_ui/blok/BlokParts";
import {bringDeviceMiVi, deviceSeriesRow, useSignedIn} from "@/app/_ui/blok/data";
import InstallSheet from "@/app/_ui/install/InstallSheet";
import {PlayerTabPage} from "@/app/_ui/shell/PlayerTabPage";
import {ErrorNote, LoadingRows, rowFocus} from "@/app/_ui/sp";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
import {Box} from "@mui/material";
import React, {useCallback, useEffect, useState} from "react";

// Trešeta blok, the player's third tab on the phone (REDESIGN_PLAN.md package 5; canvas BlokPrazno, BlokDvoboji,
// BlokA2Izreka). The first time, two big choices; then the unfinished partija played last in navy (answer 43), or
// Izreka dana when none is unfinished, Nova partija, and every serija newest played first (answer 44); a serija's row
// opens its unfinished partija, else its last partija's win screen (DECISIONS 125). A guest's Mi · Vi lives on the
// phone and goes to the account after logging in (answers 8, 42). Public. The computer has no Blok (answer 15) and
// goes to its Početna. Opened in the phone's browser, the install sheet comes up here as on Početna (same week-long
// snooze after Nastavi u pregledniku), since Blok is often the first page a guest opens.

export default function BlokPage() {
  return (
    <>
      <BlokContent />
      <InstallSheet />
    </>
  );
}

function BlokContent() {
  const signedIn = useSignedIn();
  const showGuestSheet = useGuestSheet((s) => s.show);
  const [rows, setRows] = useState<BlokSeriesRow[] | null>(null);
  const [saying, setSaying] = useState<SayingView | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    if (signedIn == null) return;
    if (!signedIn) {
      const r = deviceSeriesRow();
      setRows(r ? [r] : []);
      return;
    }
    try {
      await bringDeviceMiVi().catch(() => undefined);
      setRows(bySeriesPlayed(await getBlokSeriesAPI()));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Serije se nisu učitale.");
    }
  }, [signedIn]);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    getSayingTodayAPI()
      .then(setSaying)
      .catch(() => setSaying(null));
  }, []);

  const toTeams = () => showGuestSheet("/blok/ekipe");

  if (error) {
    return (
      <PlayerTabPage tab="blok" title="Blok" desktopHref="/">
        <ErrorNote onRetry={load}>{error}</ErrorNote>
      </PlayerTabPage>
    );
  }
  if (rows == null) {
    return (
      <PlayerTabPage tab="blok" title="Blok" desktopHref="/">
        <LoadingRows rows={4} height={72} />
      </PlayerTabPage>
    );
  }

  // the first time (BlokPrazno): no empty list, two big choices
  if (rows.length === 0) {
    return (
      <PlayerTabPage tab="blok" title="Blok" desktopHref="/">
        <Box sx={{display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: "12px", p: "26px 12px 10px"}}>
          <ScoreSheetDrawing />
          <Box component="h2" sx={{m: 0, fontFamily: font.display, fontSize: 26, fontWeight: 800}}>
            Tvoj trešeta blok
          </Box>
          <Box component="p" sx={{m: 0, fontSize: 15, lineHeight: 1.45, color: color.ink2, maxWidth: 300}}>
            Upiši partije koje igraš doma ili u kafiću. Rezultat se zbraja dok ne kreneš novu seriju.
          </Box>
        </Box>
        <ChoiceCard icon={<MiViMark />} iconBg={color.paper} title="Mi protiv Vi" text="Brzo, bez imena. Za stol doma." href="/blok/mi-vi/nova" />
        {signedIn ? (
          <ChoiceCard icon={<GroupsRoundedIcon />} iconBg={color.navy} iconInk={color.white} title="S ekipama iz aplikacije" text="Tvoja ekipa protiv druge. Pamti se kod svih." href="/blok/ekipe" />
        ) : (
          <ChoiceCard icon={<GroupsRoundedIcon />} iconBg={color.navy} iconInk={color.white} title="S ekipama iz aplikacije" text="Tvoja ekipa protiv druge. Pamti se kod svih." onClick={toTeams} />
        )}
        <NotRatedNote />
      </PlayerTabPage>
    );
  }

  const open = latestOpen(rows);
  return (
    <PlayerTabPage tab="blok" title="Blok" desktopHref="/">
      {open ? <OpenGameCard row={open} href={continueHref(open)} /> : saying && <SayingCard saying={saying} addHref={signedIn ? "/blok/izreka" : null} />}
      <Box
        component={TransitionLink}
        href="/blok/nova"
        sx={{flex: "none", height: 56, borderRadius: "28px", background: color.green, color: color.white, fontWeight: 700, fontSize: 17, boxShadow: shadow.action, display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", textDecoration: "none", "&:focus-visible": rowFocus}}
      >
        <AddRoundedIcon aria-hidden />
        Nova partija
      </Box>
      <Box sx={{display: "flex", justifyContent: "space-between", alignItems: "baseline", p: "8px 4px 0"}}>
        <Box component="h2" sx={{m: 0, fontSize: 13, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: color.muted}}>
          Serije
        </Box>
        {signedIn && (
          <Box component={TransitionLink} href="/blok/povijest" sx={{fontSize: 14, fontWeight: 600, color: color.navy, minHeight: 32, display: "flex", alignItems: "center"}}>
            Povijest
          </Box>
        )}
      </Box>
      <Box component="ul" aria-label="Serije" sx={{listStyle: "none", m: 0, p: 0, display: "flex", flexDirection: "column", gap: "12px"}}>
        {rows.map((r) => (
          <Box component="li" key={`${r.kind}${r.id}`} sx={{display: "flex", flexDirection: "column"}}>
            <SeriesRowCard row={r} href={seriesHref(r)} />
          </Box>
        ))}
      </Box>
      <NotRatedNote sx={{justifyContent: "flex-start", px: "4px"}} />
    </PlayerTabPage>
  );
}
