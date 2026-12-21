"use client";

import {color, ease, font, shadow, teamColor, tint} from "@/app/_styles/tokens";
import {buttonBase, SHORT_WINDOW, tabular} from "@/app/_ui/sp";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import {Box} from "@mui/material";
import React from "react";
import {ZVANJA_VALUES, Zvanje} from "@/app/_lib/game/scoring";

// The parts of the hand entry steps (Claude Design ScorepadPhone: trump, zvanja, score), shared by the players' wizard
// and the admin's phone scorepad (admin-mobile 26–28). They only draw; the caller keeps the hand. Index 0 is the left
// team (green), 1 the right one (red).

// the strip's ground when its box isn't picked: the team's colour, faint enough for its text to stay readable
const STRIP_TINT = [tint.green[9], tint.red[6]] as const;

// The strip at the bottom of a team's box on the points step (Claude Design "Zvanja na upisu bodova", option B): the
// team's zvanja and its total with them, "Zvanja +7 · Σ 14", or "Bez zvanja · Σ 4"; the box above it holds the points
// only. compact: the desktop panels' smaller boxes.
export function ZvanjaStrip({zvanja, points, on, team, compact}: {zvanja: number; points: number; on: boolean; team: 0 | 1; compact?: boolean}) {
  return (
    <Box
      component="span"
      aria-hidden
      sx={{
        flex: "none",
        height: compact ? 28 : 34,
        [SHORT_WINDOW]: compact ? {height: 24} : {},
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "8px",
        px: compact ? "14px" : "16px",
        background: on ? tint.scrim[28] : STRIP_TINT[team],
        color: on ? color.white : teamColor[team],
        fontSize: compact ? 12 : 13,
        fontWeight: 700,
        whiteSpace: "nowrap",
        transition: "background 200ms ease, color 200ms ease",
        ...tabular,
      }}
    >
      {zvanja > 0 ? (
        <span>Zvanja +{zvanja}</span>
      ) : (
        <Box component="span" sx={{color: on ? tint.white[70] : color.muted}}>
          Bez zvanja
        </Box>
      )}
      <span>Σ {points + zvanja}</span>
    </Box>
  );
}

// what each zvanje's button says under its value
const ZVANJE_HINT: Record<Zvanje, string> = {3: "tri iste · napola", 4: "četiri iste"};

// Step 1: the two big team cards, one picked as the caller
export function CallerCards({names, caller, onPick, disabled}: {names: readonly [string, string] | string[]; caller: 0 | 1 | null; onPick: (i: 0 | 1) => void; disabled?: boolean}) {
  return (
    <Box role="radiogroup" aria-label="Tko je zvao" sx={{flex: 1, display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px", alignContent: "center", py: "16px"}}>
      {([0, 1] as const).map((i) => {
        const on = caller === i;
        return (
          <Box
            key={i}
            component="button"
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            onClick={() => onPick(i)}
            sx={{
              ...buttonBase,
              position: "relative",
              height: 200,
              borderRadius: "24px",
              border: `2.5px solid ${teamColor[i]}`,
              background: color.white,
              overflow: "hidden",
              animation: on ? "spSel 420ms cubic-bezier(.3,1.4,.5,1)" : "none",
            }}
          >
            <Box
              aria-hidden
              sx={{
                position: "absolute",
                left: "50%",
                top: "50%",
                width: 270,
                height: 270,
                borderRadius: "50%",
                background: teamColor[i],
                transform: `translate(-50%,-50%) scale(${on ? 1 : 0})`,
                transition: `transform 360ms ${ease}`,
              }}
            />
            <Box
              sx={{
                position: "relative",
                height: "100%",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: "10px",
                px: "10px",
                color: on ? color.white : teamColor[i],
                transition: "color 200ms ease",
              }}
            >
              <CheckCircleRoundedIcon
                aria-hidden
                sx={{
                  fontSize: 34,
                  opacity: on ? 1 : 0,
                  transform: on ? "scale(1)" : "scale(.4)",
                  transition: "opacity 200ms ease 120ms, transform 300ms cubic-bezier(.3,1.5,.5,1) 120ms",
                }}
              />
              <Box component="span" sx={{fontFamily: font.display, fontSize: 22, fontWeight: 700, overflowWrap: "anywhere", textAlign: "center"}}>
                {names[i]}
              </Box>
            </Box>
          </Box>
        );
      })}
    </Box>
  );
}

// Steps 2 and 3: the two team boxes that pick which team the zvanja or points are entered for (label "Zvanja",
// "Igra"; sums: the "Σ 162" line under each box on the points step). zvanja (Treseta): on the points step each box ends
// in a ZvanjaStrip with the team's zvanja and its total, in the room the Σ line takes, so the step keeps its height.
export function TeamValueBoxes({
  names,
  label,
  values,
  sums,
  zvanja,
  active,
  onPick,
}: {
  names: readonly [string, string] | string[];
  label: string;
  values: [number, number];
  sums?: [number, number] | null;
  zvanja?: [number, number] | null;
  active: 0 | 1;
  onPick: (i: 0 | 1) => void;
}) {
  return (
    <Box role="radiogroup" aria-label={`${label}: upis za ekipu`} sx={{display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px"}}>
      {([0, 1] as const).map((i) => {
        const on = active === i;
        const strip = zvanja != null;
        return (
          <Box key={i} sx={{display: "flex", flexDirection: "column", gap: "6px", minWidth: 0}}>
            <Box
              component="button"
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={`${names[i]}: ${label.toLowerCase()} ${values[i]}${strip ? `, zvanja ${zvanja[i]}, ukupno ${values[i] + zvanja[i]}` : ""}`}
              onClick={() => onPick(i)}
              sx={{
                ...buttonBase,
                // with the strip the box also takes the Σ line's 24 px
                height: strip ? 116 : 92,
                borderRadius: "20px",
                border: `2.5px solid ${teamColor[i]}`,
                background: on ? teamColor[i] : color.white,
                color: on ? color.white : teamColor[i],
                display: "flex",
                flexDirection: "column",
                alignItems: strip ? "stretch" : "flex-start",
                justifyContent: "center",
                gap: strip ? 0 : "2px",
                px: strip ? 0 : "16px",
                overflow: "hidden",
                transition: "background 200ms ease, color 200ms ease",
                minWidth: 0,
              }}
            >
              <Box
                component="span"
                sx={strip ? {flex: 1, display: "flex", flexDirection: "column", alignItems: "flex-start", justifyContent: "center", gap: "2px", px: "16px", minWidth: 0} : {display: "contents"}}
              >
                <Box component="span" sx={{fontSize: 12, fontWeight: 600, letterSpacing: ".08em", textTransform: "uppercase", maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap"}}>
                  {label} · {names[i]}
                </Box>
                <Box component="span" sx={{fontFamily: font.display, fontSize: 38, fontWeight: 800, lineHeight: 1, ...tabular}}>
                  {values[i]}
                </Box>
              </Box>
              {strip && <ZvanjaStrip zvanja={zvanja[i]} points={values[i]} on={on} team={i} />}
            </Box>
            {!strip && (
              <Box aria-live="polite" sx={{height: 18, pl: "8px", fontSize: 14, fontWeight: 600, color: color.muted, ...tabular}}>
                {sums ? `Σ ${sums[i]}` : ""}
              </Box>
            )}
          </Box>
        );
      })}
    </Box>
  );
}

// A compact screen that holds the whole hand (Trešeta blok's Upis igre, Bela's DECISIONS 130 and 140) must fit above
// Nazad · Spremi on an iPhone SE (667 px) and in a phone browser with its toolbars (~550 px): below these heights its
// parts get lower. A window of 721–750 px is short too and grows into its room from the short sizes.
export const SHORT = "@media (max-height: 750px)";
export const SHORTER = "@media (max-height: 600px)";

// Trešeta blok's Upis igre (Treseta's canvas "Upis igre: zvanja u redu tipki", the user 20.12.): the keypad's keys and
// the zvanja row's (3 · 4 · Obriši zvanja) are alike: at least 52 px high (40, 35 on short screens), as high as the room
// makes them (the rows share it alike), 16 px corners, a 30 px digit (26, 24), and 10 px between them (8, 6).
const BLOK_KEY = {minHeight: 52, lineHeight: 1, fontSize: 30, [SHORT]: {minHeight: 40, fontSize: 26}, [SHORTER]: {minHeight: 35, fontSize: 24}} as const;
const BLOK_GAP = {gap: "10px", [SHORT]: {gap: "8px"}, [SHORTER]: {gap: "6px"}} as const;
// the word keys among them (Ručno, Obriši zvanja): the same key with a 17 px word (15, 14)
const BLOK_WORD = {
  ...BLOK_KEY,
  fontFamily: font.body,
  fontSize: 17,
  fontWeight: 600,
  [SHORT]: {...BLOK_KEY[SHORT], fontSize: 15},
  [SHORTER]: {...BLOK_KEY[SHORTER], fontSize: 14},
} as const;

// The zvanja step: 3 and 4 side by side for the team picked above, each click one zvanje, with how many of each (in
// the team's colour), and Obriši zvanja across the width under them. canAdd: whether one more of a value is still possible (the button is off otherwise, so a
// hand the cards can't make isn't clicked together). compact: the row above the keypad in the desktop panels (the
// players' and the admin's), lower and without the line under each value. blok: Trešeta blok's Upis igre, on the
// page's paper: 3 · 4 · Obriši zvanja in one row of keys like the keypad's (BLOK_KEY), Obriši zvanja outlined like its X,
// the row as high as a row of the keypad (it grows with the room as one).
export function ZvanjaButtons({
  label,
  counts,
  team,
  onAdd,
  onClear,
  canAdd,
  compact = false,
  blok = false,
}: {
  label: string;
  counts: Partial<Record<number, number>>;
  team: 0 | 1;
  onAdd: (v: Zvanje) => void;
  onClear: () => void;
  canAdd?: (v: Zvanje) => boolean;
  compact?: boolean;
  blok?: boolean;
}) {
  const height = blok
    ? {height: "auto", ...BLOK_KEY}
    : compact
      ? {height: 48, [SHORT_WINDOW]: {height: 40}}
      : {height: 84};
  const clearHeight = blok
    ? {height: "auto", ...BLOK_WORD}
    : compact
      ? {height: 40, [SHORT_WINDOW]: {height: 34}}
      : {height: 56};
  const radius = blok ? "16px" : compact ? "14px" : "20px";
  const badge = compact ? 24 : 28;
  return (
    <Box
      role="group"
      aria-label={label}
      sx={
        blok
          ? {flex: "1 0 auto", display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gridAutoRows: "1fr", ...BLOK_GAP}
          : compact
            ? {display: "grid", gridTemplateColumns: "repeat(2, minmax(0,1fr))", gap: "8px", [SHORT_WINDOW]: {gap: "6px"}}
            : {flex: 1, display: "grid", gridTemplateColumns: "repeat(2, minmax(0,1fr))", gap: "12px", alignContent: "center", py: "16px"}
      }
    >
      {ZVANJA_VALUES.map((v) => {
        const cnt = counts[v] ?? 0;
        const off = canAdd ? !canAdd(v) : false;
        return (
          <Box
            key={v}
            component="button"
            type="button"
            disabled={off}
            onClick={() => onAdd(v)}
            aria-label={`Zvanje ${v}${cnt ? `, upisano ${cnt}` : ""}`}
            sx={{
              ...buttonBase,
              ...height,
              position: "relative",
              borderRadius: radius,
              background: color.cream,
              color: color.navy,
              fontFamily: font.display,
              fontSize: blok ? BLOK_KEY.fontSize : compact ? 22 : 30,
              fontWeight: blok ? 700 : 800,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: "2px",
              transition: "transform 120ms ease",
              "&:active:not(:disabled)": {transform: "scale(.95)"},
            }}
          >
            {/* off: the value and its line fade, the count stays readable */}
            <Box component="span" sx={{lineHeight: 1, opacity: off ? 0.35 : 1, transition: "opacity 200ms ease"}}>
              {v}
            </Box>
            {!compact && (
              <Box
                component="span"
                aria-hidden
                sx={{fontFamily: font.body, fontSize: 11.5, fontWeight: 600, color: color.muted, lineHeight: 1.1, opacity: off ? 0.35 : 1, transition: "opacity 200ms ease"}}
              >
                {ZVANJE_HINT[v]}
              </Box>
            )}
            <Box
              key={`${team}-${cnt}`}
              component="span"
              aria-hidden
              sx={{
                position: "absolute",
                top: compact ? "-6px" : "-7px",
                right: compact ? "-6px" : "-7px",
                minWidth: badge,
                height: badge,
                px: compact ? "6px" : "7px",
                boxSizing: "border-box",
                borderRadius: `${badge / 2}px`,
                background: teamColor[team],
                color: color.white,
                fontFamily: font.body,
                fontSize: compact ? 13 : 14,
                fontWeight: 700,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                // the ring is the colour of what the buttons sit on: the panel's card, or the phone's page
                boxShadow: `0 0 0 3px ${compact && !blok ? color.white : color.paper}`,
                opacity: cnt ? 1 : 0,
                transform: cnt ? "scale(1)" : "scale(.4)",
                transition: "opacity 160ms ease, transform 200ms ease, background 200ms ease",
                animation: cnt ? "spPop 320ms ease" : "none",
              }}
            >
              {cnt || ""}
            </Box>
          </Box>
        );
      })}
      <Box
        component="button"
        type="button"
        onClick={onClear}
        sx={{
          ...buttonBase,
          ...clearHeight,
          gridColumn: blok ? "auto" : "1 / -1",
          borderRadius: radius,
          border: `2px solid ${compact && !blok ? tint.navy[25] : color.borderStrong}`,
          color: color.navy,
          fontSize: blok ? BLOK_WORD.fontSize : compact ? 14 : 15,
          fontWeight: 600,
          lineHeight: 1.15,
          px: "8px",
          textAlign: "center",
        }}
      >
        Obriši zvanja
      </Box>
    </Box>
  );
}

// Step 3: the keypad for the picked team's points. onStiglja: the Štiglja key (left out on Ručni unos, which keeps
// its place empty); keysOff: the digits are off (after Štiglja)
// compact: for a screen that holds the whole hand (Trešeta blok's Upis igre): BLOK_KEY's keys, and the keypad takes the
// height its screen gives it, its four rows alike (Bela's DECISIONS 140). onKaput (Treseta, a blok serija "na prolaz"):
// the Kaput key in Ručno's place, 11 : 0 to the picked side, as at a tournament table "na prolaz". onCustom (Treseta): the
// Ručno key in Štiglja's place, pressed while the hand is a custom one (custom).
export function PointsKeypad({
  onDigit,
  onStiglja,
  stiglja = false,
  onCustom,
  custom = false,
  onKaput,
  onClear,
  keysOff = false,
  compact = false,
}: {
  onDigit: (d: number) => void;
  onStiglja?: () => void;
  stiglja?: boolean;
  onCustom?: () => void;
  custom?: boolean;
  onKaput?: () => void;
  onClear: () => void;
  keysOff?: boolean;
  compact?: boolean;
}) {
  const key = {
    ...buttonBase,
    height: compact ? "auto" : 66,
    borderRadius: "16px",
    background: color.white,
    color: color.ink,
    fontFamily: font.display,
    fontSize: 30,
    // the line no higher than the digit, so a key's least height is minHeight, not its text's line
    ...(compact && BLOK_KEY),
    fontWeight: 700,
    boxShadow: shadow.card,
    transition: "transform 100ms ease, opacity 200ms ease",
    "&:active:not(:disabled)": {transform: "scale(.95)", background: color.lineFill},
    "&:disabled": {opacity: 0.35},
  } as const;
  return (
    <Box sx={{flex: compact ? "1 0 auto" : 1, display: "flex", flexDirection: "column", justifyContent: "flex-end", pb: compact ? 0 : "16px"}}>
      <Box role="group" aria-label="Bodovi igre" sx={{display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "10px", ...(compact && {flex: "1 0 auto", gridAutoRows: "1fr", ...BLOK_GAP})}}>
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
          <Box key={d} component="button" type="button" onClick={() => onDigit(d)} disabled={keysOff} sx={key}>
            {d}
          </Box>
        ))}
        {onStiglja ? (
          <Box
            component="button"
            type="button"
            onClick={onStiglja}
            aria-pressed={stiglja}
            sx={{...key, background: color.cream, color: color.navy, fontFamily: font.body, fontSize: 17, ...(compact && BLOK_WORD), boxShadow: "none"}}
          >
            Štiglja
          </Box>
        ) : onKaput ? (
          <Box
            component="button"
            type="button"
            onClick={onKaput}
            aria-label="Kaput: 11 : 0"
            sx={{...key, background: color.cream, color: color.navy, fontFamily: font.body, fontSize: 17, ...(compact && BLOK_WORD), boxShadow: "none"}}
          >
            Kaput
          </Box>
        ) : onCustom ? (
          <Box
            component="button"
            type="button"
            onClick={onCustom}
            aria-pressed={custom}
            sx={{...key, background: custom ? color.navy : color.cream, color: custom ? color.white : color.navy, fontFamily: font.body, fontSize: 17, ...(compact && BLOK_WORD), boxShadow: "none"}}
          >
            Ručno
          </Box>
        ) : (
          <span />
        )}
        <Box component="button" type="button" onClick={() => onDigit(0)} disabled={keysOff} sx={key}>
          0
        </Box>
        <Box
          component="button"
          type="button"
          onClick={onClear}
          aria-label="Obriši bodove"
          sx={{...key, background: "transparent", border: `2px solid ${color.borderStrong}`, color: color.navy, ...(!compact && {fontSize: 26}), boxShadow: "none"}}
        >
          X
        </Box>
      </Box>
    </Box>
  );
}
