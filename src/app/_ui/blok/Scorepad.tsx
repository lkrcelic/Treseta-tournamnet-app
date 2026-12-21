"use client";

import type {BlokGameView} from "@/app/_interfaces/blok";
import {forSide, gameState} from "@/app/_lib/blok/rules";
import {settingsLabel} from "@/app/_lib/blok/view";
import {useTransitionRouter} from "@/app/_lib/viewTransitions";
import {color, font, teamColor} from "@/app/_styles/tokens";
import {ActionBar, ErrorNote, Eyebrow, IconCircleButton, PageBar, PrimaryButton, Screen, visuallyHidden} from "@/app/_ui/sp";
import {HandList, type HandRow, ScorePanel} from "@/app/ongoing-match/ui/BoardParts";
import AddCircleRoundedIcon from "@mui/icons-material/AddCircleRounded";
import DoneRoundedIcon from "@mui/icons-material/DoneRounded";
import RestartAltRoundedIcon from "@mui/icons-material/RestartAltRounded";
import {Box} from "@mui/material";
import React, {useMemo} from "react";
import {viewerSeat} from "@/app/_lib/blok/dealer";
import {DealerMap} from "./Dealer";

// Trešeta blok's scorepad (Bela's canvas BlokSpMiVi, BlokSpEkipe, BlokSpEkipeKraj): the league's board (ScorePanel, HandList),
// the viewer's side on the left. Mi · Vi has Restart as a round icon next to Home, the title centred (note d1); a team partija shows
// the serija's tally on each board, both boards white (canvas E4: no cream for the viewer's board). Once a side reached the
// target, Kraj partije and Završi partiju in the winner's colour, as Završi meč at a league table. Treseta: the winner
// comes from the hands (matchState): level at or above the target, the partija goes on to 10 more (Izjednačeno · do 41),
// and "s ovim dosta" wins it with fewer points; a serija "na prolaz" goes to the side with more points, and level at or
// above the target plays one more hand (Izjednačeno · još jedna igra).

// The board opened the hand entry: saving goes back to it instead of pushing it again (the league's wizard does the
// same, handFlow.ts), so the phone's Back doesn't lead into a finished entry
let entryFromBoard = false;
export const markEntryFromBoard = () => {
  entryFromBoard = true;
};
export function takeEntryFromBoard(): boolean {
  const was = entryFromBoard;
  entryFromBoard = false;
  return was;
}

export function BlokScorepad({
  view,
  base,
  onFinish,
  finishing,
  finishError,
  onRestart,
  restarting,
}: {
  view: BlokGameView;
  // the scorepad's address; its hand entry is base/igra
  base: string;
  onFinish: () => void;
  finishing: boolean;
  finishError: string | null;
  // Mi · Vi only
  onRestart?: () => void;
  restarting?: boolean;
}) {
  const router = useTransitionRouter();
  const s = view.series;
  const sides = forSide(s.sides, s.viewerSide);
  const score = forSide(view.score, s.viewerSide);
  const tally = forSide(s.tally, s.viewerSide);
  // the side that won by the rules, as the viewer sees it (0: their own), and the target as it stands now
  const state = gameState(view.hands, s.target, s.matchEnd);
  const won = state.winner;
  const winner = won == null ? null : ((s.viewerSide === won ? 0 : 1) as 0 | 1);

  const rows: HandRow[] = useMemo(
    () =>
      view.hands.map((h) => {
        const [left, right] = forSide(h.totals, s.viewerSide);
        return {id: h.id, left, right};
      }),
    [view.hands, s.viewerSide]
  );

  const open = (query: string) => {
    markEntryFromBoard();
    router.push(`${base}/igra${query}`);
  };
  // the side whose board was tapped is typed first (its number in the serija's own order)
  const sideQuery = (i: 0 | 1) => `?strana=${s.viewerSide === 1 ? i + 1 : 2 - i}`;

  return (
    <Screen fill gap={0} sx={{pt: "calc(14px + env(safe-area-inset-top))"}}>
      <Box sx={{display: "flex", flexDirection: "column", gap: "12px"}}>
        <PageBar
          title={
            <Box component="span" sx={{display: "block", textAlign: "center", fontFamily: font.body, fontSize: 13, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: color.muted}}>
              {settingsLabel(s.target, s.declarations, s.matchEnd)}
            </Box>
          }
          heading={false}
          centered
          nav={{canGoBack: true, previousLabel: null, back: () => router.push("/blok", "back"), home: () => router.push("/", "back")}}
          right={
            onRestart && (
              <IconCircleButton label="Restart: partija ispočetka" size={44} onClick={onRestart} disabled={restarting || view.hands.length === 0} sx={{"& svg": {fontSize: 24}}}>
                <RestartAltRoundedIcon aria-hidden />
              </IconCircleButton>
            )
          }
        />
        <Box component="h1" sx={visuallyHidden}>
          {sides[0].name} · {sides[1].name}
        </Box>
        <Box sx={{display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: "12px"}}>
          {([0, 1] as const).map((i) => (
            <ScorePanel
              key={i}
              index={i}
              name={sides[i].name}
              wins={0}
              tally={tally[i]}
              total={score[i]}
              finalTotal={score[i]}
              threshold={state.target}
              celebrate={winner === i}
              onPick={winner == null ? () => open(sideQuery(i)) : undefined}
              pickLabel={`Upiši igru, bodovi za ${sides[i].name}`}
            />
          ))}
        </Box>
        {state.target > s.target && winner == null && (
          <Box role="status" sx={{alignSelf: "center", height: 32, px: "12px", borderRadius: "16px", background: color.cream, color: color.navy, fontSize: 14, fontWeight: 700, display: "flex", alignItems: "center"}}>
            Izjednačeno · igra se do {state.target}
          </Box>
        )}
        {/* na prolaz: level at or above the target, one more hand (a tournament's "na prolaz" flag) */}
        {state.levelAtTarget && winner == null && (
          <Box role="status" sx={{alignSelf: "center", height: 32, px: "12px", borderRadius: "16px", background: color.cream, color: color.navy, fontSize: 14, fontWeight: 700, display: "flex", alignItems: "center"}}>
            Izjednačeno · još jedna igra
          </Box>
        )}
      </Box>
      {/* Tko miješa (dizajn B): the small table between the boards and the hands, a tap changes the dealer */}
      <DealerMap
        dealer={view.dealer == null ? null : viewerSeat(view.dealer, s.viewerSide)}
        dir={s.dealDir}
        onOpen={() => router.push(`${base}/mijesa`)}
      />
      <HandList rows={rows} onOpen={(id) => open(`?igra=${id}`)} sx={{mt: "32px"}} />
      <ActionBar sx={{pt: "14px"}}>
        {winner != null && (
          <Box sx={{p: "14px 16px", borderRadius: "18px", background: color.white, display: "flex", flexDirection: "column", gap: "4px"}}>
            <Eyebrow>Kraj partije</Eyebrow>
            <Box sx={{fontSize: 16, fontWeight: 600, lineHeight: 1.35}}>
              Pobjednik partije: {sides[winner].name}
              {state.calledBy != null && " (s ovim dosta)"}. Dodirni igru za ispravak ili završi partiju.
            </Box>
          </Box>
        )}
        {finishError && <ErrorNote>{finishError}</ErrorNote>}
        {winner != null ? (
          <PrimaryButton icon={<DoneRoundedIcon />} bg={teamColor[winner]} onClick={onFinish} loading={finishing}>
            Završi partiju
          </PrimaryButton>
        ) : (
          <PrimaryButton icon={<AddCircleRoundedIcon />} onClick={() => open("")}>
            Upiši igru
          </PrimaryButton>
        )}
      </ActionBar>
    </Screen>
  );
}
