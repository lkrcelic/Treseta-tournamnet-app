"use client";

import {PlayerRatingDetail} from "@/app/_interfaces/ratings";
import {formatChange, RATING_COLUMNS, RATING_HOW, ratingChart, roundsLabel, shortDate} from "@/app/_lib/ui/ratings";
import {nightHref} from "@/app/_lib/ui/standings";
import {NOUN, plural} from "@/app/_lib/ui/text";
import {TransitionLink} from "@/app/_lib/viewTransitions";
import {color, font, shadow, tint} from "@/app/_styles/tokens";
import {buttonBase, Card, changeInk, ChipLink, ellipsis, ProvisionalTag, ResultPill, rowFocus, stretchedArea, tabular, VisuallyHidden} from "@/app/_ui/sp";
import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import StyleRoundedIcon from "@mui/icons-material/StyleRounded";
import {Box, keyframes, Theme} from "@mui/material";
import type {SystemStyleObject} from "@mui/system";
import React from "react";

// Pieces of the ratings page (Claude Design "Rejting igrača"), shared by the phone and desktop layouts

const NARROW_PHONE = "@media (max-width: 379.98px)";

// The cream card on top of a player's detail: name, team, rounds, the big rating, the last change and the place. The
// whole card opens the player's page (handoff §6/§7): "Profil ›" on the phone, "Profil igrača ›" on the desktop is the
// link, stretched over the card, so the card's text still reads as text.
export function PlayerCard({detail, desktop = false}: {detail: PlayerRatingDetail; desktop?: boolean}) {
  const {player, total} = detail;
  return (
    <Box
      component="section"
      aria-label="Rejting igrača"
      sx={{
        position: "relative",
        background: color.cream,
        borderRadius: "24px",
        p: desktop ? "22px" : "20px",
        display: "flex",
        flexDirection: "column",
        gap: "14px",
        flex: "none",
        transition: "filter 150ms ease, transform 150ms ease",
        // inside the card: the desktop's detail column scrolls and would cut a ring outside it
        "&:has(a:focus-visible)": rowFocus,
        "@media (hover: hover)": {"&:has(a:hover)": {filter: "brightness(.98)"}},
        "&:has(a:active)": {transform: "scale(.99)"},
      }}
    >
      <Box sx={{display: "flex", flexDirection: "column", gap: "3px"}}>
        {/* the phone page's heading (its bar only says "Rejting"); on the computer the page's title is above it */}
        <Box component={desktop ? "h2" : "h1"} sx={{m: 0, fontFamily: font.display, fontSize: 28, fontWeight: 800, lineHeight: 1.05, letterSpacing: "-.01em", textWrap: "pretty"}}>
          {player.name}
        </Box>
        <Box sx={{display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px"}}>
          {/* the handle first: the username is public (#88) */}
          <Box sx={{minWidth: 0, fontSize: 15, color: color.ink2}}>{[`@${player.username}`, player.team, roundsLabel(player.rounds)].filter(Boolean).join(" · ")}</Box>
          <ChipLink
            href={`/players/${player.id}`}
            height={desktop ? 32 : 30}
            tone="white"
            title="Otvori profil igrača"
            aria-label={`Profil igrača ${player.name}`}
            sx={{"&::after": {...stretchedArea["&::after"], borderRadius: "24px"}, "&:focus-visible": {outline: "none"}}}
          >
            {desktop ? "Profil igrača" : "Profil"}
          </ChipLink>
        </Box>
      </Box>
      {/* a phone under 380 px: the rating a size smaller, so "+15 zadnja večer" still fits beside it; on an even narrower
          one the change and the place go under it, on the right */}
      <Box sx={{display: "flex", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: "10px 12px", [NARROW_PHONE]: {columnGap: "8px"}}}>
        <Box sx={{display: "flex", flexDirection: "column", gap: "6px"}}>
          <Box sx={{fontFamily: font.display, fontSize: desktop ? 60 : 64, [NARROW_PHONE]: {fontSize: 56}, fontWeight: 800, lineHeight: 0.9, letterSpacing: "-.03em", ...tabular}}>
            {player.rating}
            <VisuallyHidden> {plural(player.rating, ...NOUN.bod)} rejtinga</VisuallyHidden>
          </Box>
          {player.provisional && (
            <Box sx={{alignSelf: "flex-start"}}>
              <ProvisionalTag size="lg" />
            </Box>
          )}
        </Box>
        <Box sx={{ml: "auto", display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "6px", pb: "4px"}}>
          {player.rounds > 0 && (
            <Box component="span" sx={{height: 30, display: "flex", alignItems: "center", px: "10px", borderRadius: "15px", background: color.white, color: changeInk(player.change), fontSize: desktop ? 15 : 16, fontWeight: 700, whiteSpace: "nowrap", ...tabular}}>
              {formatChange(player.change)} zadnja večer
            </Box>
          )}
          <Box component="span" sx={{fontSize: 14, fontWeight: 600, color: color.navy, whiteSpace: "nowrap"}}>
            #{player.rank} od {total}
          </Box>
        </Box>
      </Box>
    </Box>
  );
}

// "Kroz večeri": the rating after each night, from the 1500 start (the desktop card has a little more room at the sides)
export function RatingChartCard({detail, width, desktop = false}: {detail: PlayerRatingDetail; width: number; desktop?: boolean}) {
  const H = 130;
  const chart = ratingChart(detail.history.map((h) => h.rating), width, H);
  const first = detail.history[0];
  const last = detail.history[detail.history.length - 1];
  return (
    <Card component="section" aria-label="Rejting kroz večeri" sx={{borderRadius: "22px", p: desktop ? "16px 18px 12px" : "16px 16px 12px", display: "flex", flexDirection: "column", gap: "10px", flex: "none"}}>
      <Box sx={{fontSize: 13, fontWeight: 600, letterSpacing: ".1em", textTransform: "uppercase", color: color.muted}}>Kroz večeri</Box>
      <Box component="svg" viewBox={`0 0 ${width} ${H}`} width="100%" role="img" aria-label={`Rejting od ${first ? shortDate(first.night) : ""} do ${last ? shortDate(last.night) : ""}: sada ${detail.player.rating}`} sx={{display: "block", overflow: "visible"}}>
        <path d={chart.area} fill={tint.navy[7]} />
        <line x1={0} x2={width} y1={chart.baseY} y2={chart.baseY} stroke={color.rule} strokeWidth={1.5} strokeDasharray="4 4" />
        <path d={chart.line} fill="none" stroke={color.navy} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={chart.end.x} cy={chart.end.y} r={5} fill={color.navy} stroke={color.white} strokeWidth={2} />
      </Box>
      <Box sx={{display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12, color: color.muted, ...tabular}}>
        <span>{first ? shortDate(first.night) : ""}</span>
        <Box component="span" sx={{display: "flex", alignItems: "center", gap: "6px"}}>
          <Box component="span" aria-hidden sx={{width: 16, borderTop: `1.5px dashed ${color.rule}`}} />
          Početak 1500
        </Box>
        <span>{last ? shortDate(last.night) : ""}</span>
      </Box>
    </Card>
  );
}

// a night's row as a link
const nightLink = {
  ...buttonBase,
  textDecoration: "none",
  textAlign: "left",
  color: color.ink,
  transition: "background 150ms ease",
  "&:hover": {background: color.paper2},
  "&:focus-visible": rowFocus,
} as const;

// The player's last five nights: date, who they played, matches won:lost, the change. A night opens that league's
// Dnevni poredak with the player's team highlighted (one without a league is not a link).
export function LastNights({detail, desktop = false}: {detail: PlayerRatingDetail; desktop?: boolean}) {
  const rows = detail.lastNights.map((n) => {
    const href = n.league_id != null ? nightHref(n.league_id, n.night, n.team_id) : null;
    const row = {
      height: desktop ? 50 : 54,
      boxSizing: "border-box",
      display: "grid",
      gridTemplateColumns: `${desktop ? 56 : 52}px minmax(0,1fr) auto ${desktop ? 52 : 48}px 22px`,
      gap: "10px",
      alignItems: "center",
      p: desktop ? "0 12px 0 18px" : "0 10px 0 16px",
    } as const;
    return (
      <Box
        component="li"
        key={n.night}
        sx={{borderTop: desktop ? `1px solid ${color.divider}` : undefined, borderBottom: desktop ? undefined : `1px solid ${color.line}`, "&:last-of-type": desktop ? undefined : {borderBottom: "none"}}}
      >
        <Box {...(href ? {component: TransitionLink, href} : {component: "div"})} sx={{...(href && nightLink), ...row}}>
          <Box component="span" sx={{fontSize: 14, color: color.muted, ...tabular}}>
            {shortDate(n.night)}
          </Box>
          <Box component="span" title={n.opponents.join(", ")} sx={{fontSize: 15, fontWeight: 600, ...ellipsis}}>
            {n.opponents.length ? `vs ${n.opponents.join(", ")}` : "—"}
          </Box>
          <ResultPill won={n.won} lost={n.lost} />
          <Box component="span" sx={{textAlign: "right", fontSize: 15, fontWeight: 700, color: changeInk(n.change), ...tabular}}>
            {formatChange(n.change)}
          </Box>
          {href ? <ChevronRightRoundedIcon aria-hidden sx={{fontSize: 22, color: color.navy}} /> : <span />}
        </Box>
      </Box>
    );
  });

  if (desktop) {
    return (
      <Card component="section" aria-labelledby="rt-nights" sx={{borderRadius: "22px", overflow: "hidden", flex: "none"}}>
        <Box id="rt-nights" sx={{p: "14px 18px 6px", fontSize: 13, fontWeight: 600, letterSpacing: ".1em", textTransform: "uppercase", color: color.muted}}>
          Zadnje večeri
        </Box>
        <Box component="ol" sx={{listStyle: "none", m: 0, p: 0}}>
          {rows}
        </Box>
      </Card>
    );
  }
  return (
    <Box component="section" aria-labelledby="rt-nights" sx={{display: "flex", flexDirection: "column", gap: "8px", flex: "none"}}>
      <Box id="rt-nights" sx={{px: "6px", fontSize: 13, fontWeight: 600, letterSpacing: ".1em", textTransform: "uppercase", color: color.muted}}>
        Zadnje večeri
      </Box>
      <Card component="ol" sx={{listStyle: "none", m: 0, p: 0, borderRadius: "22px", overflow: "hidden"}}>
        {rows}
      </Card>
    </Box>
  );
}

// A player without a rated round (8e): instead of the chart and the nights. The desktop card has no icon and no shadow.
export function NoRoundsCard({desktop = false}: {desktop?: boolean}) {
  return (
    <Card sx={{borderRadius: "22px", p: "36px 24px", display: "flex", flexDirection: "column", alignItems: "center", gap: "10px", textAlign: "center", flex: "none", boxShadow: desktop ? "none" : undefined}}>
      {!desktop && (
        <Box aria-hidden sx={{width: 60, height: 60, borderRadius: "50%", background: color.paper, color: color.navy, display: "flex", alignItems: "center", justifyContent: "center", "& svg": {fontSize: 30}}}>
          <StyleRoundedIcon />
        </Box>
      )}
      <Box sx={{fontFamily: font.display, fontSize: desktop ? 20 : 21, fontWeight: 800}}>Još nema odigranih kola</Box>
      <Box sx={{fontSize: 15, lineHeight: 1.45, color: color.muted, textWrap: "pretty"}}>Rejting kreće od 1500 i mijenja se nakon prve odigrane večeri.</Box>
    </Card>
  );
}

export type InfoView = "cols" | "how";
export const infoTitle = (view: InfoView) => (view === "how" ? "Kako se računa rejting?" : "Što znače stupci?");

// "Što znače stupci?" (every column in one sentence) and "Kako se računa rejting?", with a button to switch
export function RatingsInfo({view, onSwitch, compact = false}: {view: InfoView; onSwitch: (view: InfoView) => void; compact?: boolean}) {
  const switchSx = {...buttonBase, height: compact ? 44 : 52, borderRadius: compact ? "12px" : "16px", background: color.paper, color: color.navy, fontSize: compact ? 15 : 16, fontWeight: 600, display: "flex", alignItems: "center", "& svg": {fontSize: compact ? 20 : 22}} as const;
  if (view === "how") {
    return (
      <>
        <Box component="ol" sx={{listStyle: "none", m: 0, p: 0, display: "flex", flexDirection: "column", gap: compact ? "8px" : "14px"}}>
          {RATING_HOW.map((t, i) => (
            <Box component="li" key={t} sx={{display: "flex", gap: compact ? "12px" : "14px", alignItems: "flex-start", py: compact ? "4px" : 0}}>
              <Box component="span" aria-hidden sx={{width: compact ? 28 : 30, height: compact ? 28 : 30, flex: "none", borderRadius: "50%", background: color.navy, color: color.white, fontSize: compact ? 13 : 14, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center"}}>
                {i + 1}
              </Box>
              <Box component="span" sx={{pt: compact ? "3px" : "4px", fontSize: compact ? 15 : 16, lineHeight: 1.45, color: color.ink, textWrap: "pretty"}}>
                {t}
              </Box>
            </Box>
          ))}
        </Box>
        <Box component="button" type="button" onClick={() => onSwitch("cols")} sx={{...switchSx, gap: "6px", px: compact ? "10px" : "12px"}}>
          <ChevronLeftRoundedIcon />
          Što znače stupci?
        </Box>
      </>
    );
  }
  return (
    <>
      <Box component="dl" sx={{m: 0, display: "flex", flexDirection: "column"}}>
        {RATING_COLUMNS.map(([k, v], i) => (
          <Box key={k} sx={{display: "grid", gridTemplateColumns: `${compact ? 96 : 92}px minmax(0,1fr)`, gap: "12px", alignItems: "start", py: compact ? "8px" : "12px", borderBottom: i < RATING_COLUMNS.length - 1 ? `1px solid ${color.line}` : "none"}}>
            <Box component="dt" sx={{justifySelf: "start", height: compact ? 24 : 26, display: "flex", alignItems: "center", px: compact ? "8px" : "9px", borderRadius: compact ? "7px" : "8px", background: k === "Privremeno" ? "transparent" : color.paper, border: k === "Privremeno" ? `1px solid ${tint.navy[40]}` : "1px solid transparent", color: color.navy, fontSize: compact ? 12.5 : 13, fontWeight: 700}}>
              {k}
            </Box>
            <Box component="dd" sx={{m: 0, fontSize: compact ? 14 : 15, lineHeight: 1.45, color: color.ink, textWrap: "pretty"}}>
              {v}
            </Box>
          </Box>
        ))}
      </Box>
      <Box component="button" type="button" onClick={() => onSwitch("how")} sx={{...switchSx, justifyContent: "space-between", px: compact ? "14px" : "16px"}}>
        Kako se računa rejting?
        <ChevronRightRoundedIcon />
      </Box>
    </>
  );
}

// ---------- while loading ----------

// the placeholders breathe (8f): .55 → 1 → .55 every 1.2 s; still when the system asks for less motion
const breathe = keyframes`0%,100%{opacity:.55}50%{opacity:1}`;
const breathing = {animation: `${breathe} 1.2s ease-in-out infinite`, "@media (prefers-reduced-motion: reduce)": {animation: "none"}} as const;
// the name lines' widths, row after row
const NAME_WIDTHS = [62, 48, 70, 55, 66, 44, 60, 52];
const bar = (height: number, width: number | string, fill: string, radius: number) => ({height, width, borderRadius: `${radius}px`, background: fill});

// The list while it loads (8f): a rank circle, the name and the line under it, the rating. grid: the desktop table's
// grid-template-columns (sx), so the placeholders sit under its column labels (and its Promjena and Kola get one each).
export function RatingSkeletonRows({rows, height, grid}: {rows: number; height: number; grid?: SystemStyleObject<Theme>}) {
  const desktop = grid != null;
  return (
    <Box role="status" aria-label="Učitavanje">
      {Array.from({length: rows}, (_, i) => (
        <Box
          key={i}
          aria-hidden
          sx={{
            height,
            display: "grid",
            gridTemplateColumns: "30px minmax(0,1fr) 56px",
            columnGap: desktop ? 0 : "10px",
            ...grid,
            alignItems: "center",
            p: desktop ? "0 18px" : "0 16px 0 12px",
            borderBottom: `1px solid ${desktop ? color.divider : color.line}`,
            ...breathing,
          }}
        >
          <Box sx={{...bar(desktop ? 30 : 28, desktop ? 30 : 28, color.lineFill, 0), borderRadius: "50%"}} />
          <Box sx={{display: "flex", flexDirection: "column", gap: "7px", minWidth: 0}}>
            <Box sx={bar(12, `${NAME_WIDTHS[i % NAME_WIDTHS.length]}%`, color.lineFill, 6)} />
            <Box sx={bar(9, "58%", color.paper2, 5)} />
          </Box>
          <Box sx={{...bar(20, desktop ? 64 : "100%", color.lineFill, 6), justifySelf: "end"}} />
          {desktop && (
            <>
              <Box sx={{...bar(14, 34, color.lineFill, 6), justifySelf: "end"}} />
              <Box sx={{...bar(14, 22, color.lineFill, 6), justifySelf: "end"}} />
            </>
          )}
        </Box>
      ))}
    </Box>
  );
}

// A player's detail while it loads (it used to be a spinner): the cream card and a white card where the chart goes
export function DetailSkeleton({desktop = false}: {desktop?: boolean}) {
  return (
    <Box role="status" aria-label="Učitavanje" sx={{display: "flex", flexDirection: "column", gap: "14px", flex: "none"}}>
      <Box aria-hidden sx={{height: desktop ? 200 : 190, borderRadius: "24px", background: color.cream, ...breathing}} />
      <Box aria-hidden sx={{height: 200, borderRadius: "22px", background: color.white, boxShadow: shadow.card, ...breathing}} />
    </Box>
  );
}
