"use client";

import {OpenTable} from "@/app/_hooks/useOpenTable";
import useIsDesktop from "@/app/_hooks/useIsDesktop";
import {color, font, shadow, teamOnNavy, tint} from "@/app/_styles/tokens";
import {SmokingMark} from "@/app/_ui/smoking/SmokingParts";
import {koloLabel} from "@/app/_ui/home/TonightCards";
import {startCardScore} from "@/app/_lib/ui/openTable";
import {buttonBase, FitText, InitialsAvatar, Spinner, TeamDot} from "@/app/_ui/sp";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import PlayArrowRoundedIcon from "@mui/icons-material/PlayArrowRounded";
import SmokingRoomsRoundedIcon from "@mui/icons-material/SmokingRoomsRounded";
import {Box} from "@mui/material";

// Započni igru: the player's table of the open round (table number, the smoking mark, both teams; Nastavi igru once a
// match is running). A league's table says which of its place's Kola tonight it is ("Kolo 1/3", LOCATIONS_PLAN.md,
// decision 20); the place itself isn't on it. On the phone it is the canvas Plave kartice's card (8. 12., DECISIONS
// 136): the small STOL chip with the smoking mark inside it, the Kolo without a score, a small cream chevron at the
// row's end (the card opens the table), each team with its initials and a 27 px title; while the table opens, a spinner
// takes the chevron's place, so nothing moves. The computer keeps the card it had (dots, the score, cream circle, 42 px).
// koloText: the Kolo in words where the numbers don't say it (Švicarac + playoff: "Kolo 5/9 · Glavna", "1/4 finala · do 2
// pobjede", FP1, FP4)
export function StartCard({table, starting, onStart, errorId, koloText}: {table: OpenTable; starting: boolean; onStart: () => void; errorId?: string; koloText?: string | null}) {
  const live = table.score != null;
  const desk = useIsDesktop();
  return (
    <Box
      component="button"
      type="button"
      onClick={onStart}
      disabled={starting}
      aria-busy={starting || undefined}
      aria-describedby={errorId}
      sx={{
        ...buttonBase,
        position: "relative",
        minHeight: desk ? 200 : 194,
        flex: "none",
        borderRadius: "24px",
        background: color.navy,
        color: color.white,
        p: "20px 20px 22px 22px",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        alignItems: "stretch",
        gap: "14px",
        textAlign: "left",
        boxShadow: shadow.hero,
        // grows into the scoreboard on Započni igru (the board's root has the same name)
        viewTransitionName: "table",
        transition: "transform 120ms ease",
        "&:active:not(:disabled)": {transform: "scale(.98)"},
      }}
    >
      <Box sx={{display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "12px"}}>
        {/* the card's width up to the computer's play circle (none on the phone), so the teams' names (FitText) have a
            width to fit to */}
        <Box sx={{flex: 1, display: "flex", flexDirection: "column", gap: desk ? "8px" : "18px", minWidth: 0}}>
          <Box sx={{display: "flex", alignItems: "center", gap: "8px"}}>
            <Box
              component="span"
              sx={{
                display: "flex",
                alignItems: "center",
                background: color.cream,
                color: color.navy,
                fontWeight: 800,
                letterSpacing: ".08em",
                ...(desk ? {height: 28, px: "10px", borderRadius: "9px", fontSize: 13} : {height: 24, px: "11px", borderRadius: "12px", fontSize: 11}),
              }}
            >
              STOL {table.table ?? "–"}
              {/* the phone's smoking mark sits in the chip (01 A, Liga 13); the computer's beside it */}
              {table.smoking && !desk && (
                <Box component="span" role="img" aria-label="Pušački stol" title="Pušački stol" sx={{display: "inline-flex", ml: "6px", "& svg": {fontSize: 14}}}>
                  <SmokingRoomsRoundedIcon aria-hidden />
                </Box>
              )}
            </Box>
            {table.smoking && desk && <SmokingMark variant="onNavy" />}
            {((live && desk) || table.kolo || koloText) && (
              <Box component="span" sx={{fontSize: 13, fontWeight: 700, color: color.cream, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums"}}>
                {/* the computer adds the running match's points; the phone has the Kolo only (the user, 8. 12.) */}
                {[koloText ?? (table.kolo ? koloLabel(table.kolo) : null), desk ? startCardScore(table) : null].filter(Boolean).join(" · ")}
              </Box>
            )}
            {!desk && (
              <Box component="span" aria-hidden sx={{ml: "auto", flex: "none", width: 22, height: 22, display: "flex", alignItems: "center", justifyContent: "center", color: color.cream}}>
                {starting ? <Spinner size={16} tone="white" /> : <ChevronRightRoundedIcon sx={{fontSize: 22}} />}
              </Box>
            )}
          </Box>
          <Box sx={{display: "flex", flexDirection: "column", gap: desk ? "2px" : "16px", minWidth: 0, fontSize: 17, fontWeight: 600, lineHeight: 1.2}}>
            {[table.myTeam, table.opponent].map((name, k) => (
              <TeamName key={k} name={name} side={k} conferences={table.conferences} desk={desk} />
            ))}
          </Box>
        </Box>
        {desk && (
          <Box component="span" aria-hidden sx={{width: 52, height: 52, flex: "none", borderRadius: "50%", background: color.cream, color: color.navy, display: "flex", alignItems: "center", justifyContent: "center"}}>
            {starting ? <Spinner size={22} /> : <PlayArrowRoundedIcon sx={{fontSize: 32}} />}
          </Box>
        )}
      </Box>
      <Box component="span" sx={{fontFamily: font.display, fontWeight: 800, whiteSpace: "nowrap", ...(desk ? {fontSize: 42, letterSpacing: "-.02em", lineHeight: 1} : {fontSize: 27, lineHeight: 1.02})}}>
        {live ? "Nastavi igru" : "Započni igru"}
      </Box>
    </Box>
  );
}

// a team on the card, side 0 the player's own: the computer's dot, or the phone's initials in a cream circle with a
// white ring. Treseta: in a league with conferences the dot is the team's conference (with a white ring, as those
// colors are dark), on the computer in place of the side's color and on the phone beside the initials
function TeamName({name, side, conferences, desk}: {name: string; side: number; conferences: OpenTable["conferences"]; desk: boolean}) {
  const conference = conferences?.[side];
  const dot = conferences ? <TeamDot color={conference?.color ?? null} ring onNavy label={conference?.name} /> : null;
  return (
    <Box component="span" sx={{display: "flex", alignItems: "center", gap: desk ? "8px" : "14px", minWidth: 0}}>
      {desk ? (
        dot ?? <TeamDot color={teamOnNavy[side]} />
      ) : (
        <>
          <InitialsAvatar name={name} size={26} sx={{fontSize: 10, fontWeight: 800, boxShadow: `0 0 0 2px ${tint.white[90]}`}} />
          {dot}
        </>
      )}
      <FitText sx={{flex: 1}}>{name}</FitText>
    </Box>
  );
}
