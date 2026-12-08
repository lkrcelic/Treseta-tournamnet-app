"use client";

import {newestFirst} from "@/app/_lib/ui/handRows";
import {count, NOUN} from "@/app/_lib/ui/text";
import {color, ease, font, shadow, teamColor, teamTint, teamTrack, tint} from "@/app/_styles/tokens";
import {buttonBase, Card, ellipsis, EmptyState, FitText, rowFocus, Segmented, tabular, visuallyHidden} from "@/app/_ui/sp";
import {TransitionLink} from "@/app/_lib/viewTransitions";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import {Box, SxProps, Theme} from "@mui/material";
import React from "react";

// One team's running total: name, round-win pips, big score and progress towards the threshold.
// href: the name opens the team (Pregled stola); mine: the viewer's own team, cream with a navy ring.
// onPick: the whole card is a button (the scoreboard: opens the hand entry with this team as the caller).
// tally: Bela blok's serija, the partije this side won ("● 3") in place of the round's pips.
export function ScorePanel({
  index,
  name,
  wins,
  total,
  finalTotal,
  threshold,
  celebrate,
  popPip,
  size = "phone",
  href,
  mine = false,
  of = 2,
  onPick,
  pickLabel,
  tally,
}: {
  index: 0 | 1;
  name: string;
  wins: number;
  total: number;
  // the real total (total is the animated value); announced to screen readers when it changes
  finalTotal?: number;
  threshold: number;
  celebrate: boolean;
  popPip?: boolean;
  size?: "phone" | "desktop";
  href?: string;
  mine?: boolean;
  // the matches the table plays: a win pip each (2 in a league, a tournament's table can play 1)
  of?: number;
  onPick?: () => void;
  // the button's name for screen readers
  pickLabel?: string;
  tally?: number;
}) {
  const c = teamColor[index];
  const desk = size === "desktop";
  const pct = Math.min(100, (total / threshold) * 100);
  return (
    <Card
      sx={{
        position: "relative",
        overflow: "hidden",
        borderRadius: desk ? "24px" : "22px",
        p: desk ? "18px 22px 20px" : "14px 14px 16px",
        display: "flex",
        flexDirection: "column",
        gap: desk ? "8px" : "6px",
        minWidth: 0,
        ...(mine && {background: color.cream2, boxShadow: `${shadow.card}, ${shadow.selectRing}`}),
      }}
    >
      <Box aria-hidden sx={{position: "absolute", inset: 0, background: teamTint[index], opacity: celebrate ? 1 : 0, transition: "opacity 500ms ease"}} />
      <Box sx={{position: "relative", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px"}}>
        {/* the name in three steps (FitText): full size, a bit smaller, two tiny lines */}
        <Box component="h2" sx={{m: 0, flex: 1, minWidth: 0, display: "flex", fontSize: desk ? 17 : 15, fontWeight: 600}}>
          {href ? (
            // the name and its chevron, 44 px high for the thumb (it reaches into the card's padding); the link is as wide
            // as the name, and FitText fits it to the heading's room
            <Box
              component={TransitionLink}
              href={href}
              aria-label={`Otvori ekipu ${name}`}
              sx={{
                minWidth: 0,
                height: 44,
                my: "-12px",
                mx: "-6px",
                px: "6px",
                display: "flex",
                alignItems: "center",
                gap: "2px",
                borderRadius: "10px",
                color: color.ink,
                textDecoration: "none",
                "&:active": {background: color.lineFill},
                "&:focus-visible": {...rowFocus, outlineOffset: 0},
                "& svg": {flex: "none", fontSize: 18, color: color.muted},
              }}
            >
              <FitText sx={{flex: "0 1 auto"}}>{name}</FitText>
              <ChevronRightRoundedIcon aria-hidden />
            </Box>
          ) : (
            <FitText sx={{flex: 1}}>{name}</FitText>
          )}
        </Box>
        {tally != null ? (
          <Box component="span" role="img" aria-label={`Pobjede u seriji: ${tally}`} sx={{display: "flex", alignItems: "center", gap: "5px", flex: "none", fontSize: 14, fontWeight: 700, color: c, ...tabular}}>
            <Box component="span" aria-hidden sx={{width: 8, height: 8, borderRadius: "50%", background: c}} />
            {tally}
          </Box>
        ) : (
          <Box role="img" aria-label={`${wins} od ${of} ${of === 1 ? "pobjede" : "pobjede"} u kolu`} sx={{display: "flex", gap: desk ? "6px" : "5px", flex: "none"}}>
            {Array.from({length: of}, (_, k) => k).map((k) => (
              <Box
                key={k}
                sx={{
                  width: desk ? 12 : 10,
                  height: desk ? 12 : 10,
                  boxSizing: desk ? "border-box" : "content-box",
                  borderRadius: "50%",
                  border: `2px solid ${c}`,
                  background: wins > k ? c : "transparent",
                  animation: popPip && wins === k + 1 ? "spPop 480ms ease" : "none",
                }}
              />
            ))}
          </Box>
        )}
      </Box>
      <Box
        aria-hidden
        sx={{
          position: "relative",
          fontFamily: font.display,
          fontSize: desk ? 84 : 56,
          fontWeight: 800,
          lineHeight: desk ? 0.95 : 1,
          letterSpacing: "-.03em",
          color: c,
          ...tabular,
          transformOrigin: "left center",
          animation: celebrate ? "spPulse 760ms ease-in-out 2" : "none",
        }}
      >
        {total}
      </Box>
      <Box component="span" aria-live="polite" sx={visuallyHidden}>
        {`${name}: ${count(finalTotal ?? total, NOUN.bod)}${celebrate ? ", pobjeda" : ""}`}
      </Box>
      <Box aria-hidden sx={{position: "relative", height: desk ? 5 : 4, borderRadius: "3px", background: teamTrack[index], overflow: "hidden"}}>
        <Box sx={{height: "100%", width: `${pct}%`, background: c, borderRadius: "3px", transition: `width 600ms ${ease}`}} />
      </Box>
      {onPick && (
        // laid over the card, so the card's heading stays a heading (a button can't hold one)
        <Box
          component="button"
          type="button"
          onClick={onPick}
          aria-label={pickLabel ?? name}
          sx={{
            ...buttonBase,
            position: "absolute",
            inset: 0,
            borderRadius: "inherit",
            "&:active": {background: tint.navy[4]},
            "&:focus-visible": {outline: `3px solid ${color.navy}`, outlineOffset: "-3px"},
          }}
        />
      )}
    </Card>
  );
}

export type HandRow = {id: number | null; left: number; right: number; animate?: "in" | "flash"};

// The list of hands, newest at the top (newestFirst); tapping one opens it for editing (without onOpen the list is only
// read: Pregled stola). rows come in the order played. Each hand is a row (Claude Design "Score pad", A3): both teams' totals with it counted over its points, the hand's
// winner in the team colour and the other team's points in grey, and in the middle the hand's number over the lead
// after it, in the colour of the team ahead.
// empty: what an empty list says instead of "Još nema upisanih igara".
export function HandList({
  rows,
  onOpen,
  selectedId,
  size = "phone",
  listRef,
  empty,
  sx,
}: {
  rows: HandRow[];
  onOpen?: (id: number) => void;
  empty?: React.ReactNode;
  selectedId?: number | null;
  size?: "phone" | "desktop";
  listRef?: React.Ref<HTMLDivElement>;
  sx?: SxProps<Theme>;
}) {
  const desk = size === "desktop";
  const side = (team: 0 | 1, points: number, total: number, winner: 0 | 1 | null) => (
    <Box component="span" sx={{display: "flex", flexDirection: "column", alignItems: "center", gap: "2px"}}>
      <Box component="span" sx={{fontSize: desk ? 14 : 12, fontWeight: 600, lineHeight: 1.2, color: color.muted}}>
        {total}
      </Box>
      {/* the other team's points in faint grey: they are display-size text, which needs 3:1, not 4.5:1 */}
      <Box
        component="span"
        sx={{fontFamily: font.display, fontSize: desk ? 32 : 28, fontWeight: 800, lineHeight: 1, color: winner === team ? teamColor[team] : color.faint}}
      >
        {points}
      </Box>
    </Box>
  );
  return (
    <Card
      ref={listRef}
      aria-label="Upisane igre"
      sx={[
        {flex: 1, minHeight: 0, overflowY: "auto", overscrollBehavior: "contain", borderRadius: desk ? "24px" : "22px"},
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {rows.length === 0 ? (
        empty ?? <EmptyState>Još nema upisanih igara</EmptyState>
      ) : (
        <Box component="ol" sx={{listStyle: "none", m: 0, p: 0}}>
          {newestFirst(rows).map(({row: r, number, running: h}) => {
            const selected = selectedId != null && selectedId === r.id;
            return (
              <Box component="li" key={r.id ?? `n${number}`} data-hand={r.id ?? undefined}>
                <Box
                  component={onOpen ? "button" : "div"}
                  type={onOpen ? "button" : undefined}
                  onClick={onOpen ? () => r.id != null && onOpen(r.id) : undefined}
                  aria-label={`Igra ${number}: ${r.left} prema ${r.right}, ukupno ${h.total[0]} prema ${h.total[1]}, razlika ${h.lead}${onOpen ? ". Uredi" : ""}`}
                  aria-current={selected ? "true" : undefined}
                  sx={{
                    ...buttonBase,
                    width: "100%",
                    height: desk ? 80 : 72,
                    display: "grid",
                    gridTemplateColumns: desk ? "minmax(0,1fr) 110px minmax(0,1fr)" : "minmax(0,1fr) 96px minmax(0,1fr)",
                    alignItems: "center",
                    borderBottom: `1px solid ${color.line}`,
                    background: selected ? color.cream2 : "transparent",
                    textAlign: "center",
                    ...tabular,
                    animation:
                      r.animate === "in" ? `spRowIn 420ms ${ease} both` : r.animate === "flash" ? "spRowFlash 900ms ease-out" : "none",
                    ...(onOpen && {"&:active": {background: color.lineFill}, "&:hover": desk ? {background: color.paper2} : undefined}),
                  }}
                >
                  {side(0, r.left, h.total[0], h.winner)}
                  <Box component="span" sx={{display: "flex", flexDirection: "column", alignItems: "center", gap: "5px"}}>
                    <Box component="span" sx={{fontFamily: font.display, fontSize: desk ? 24 : 22, fontWeight: 800, lineHeight: 1, color: color.ink}}>
                      {number}.
                    </Box>
                    <Box
                      component="span"
                      sx={{fontSize: desk ? 15 : 14, fontWeight: 800, lineHeight: 1, color: h.leader == null ? color.ink2 : teamColor[h.leader]}}
                    >
                      {h.lead === 0 ? "0" : `+${h.lead}`}
                    </Box>
                  </Box>
                  {side(1, r.right, h.total[1], h.winner)}
                </Box>
              </Box>
            );
          })}
        </Box>
      )}
    </Card>
  );
}

export type MatchTab = {number: number; sub: string; live?: boolean};

// Meč 1 · Meč 2 above a table's hands (Pregled stola, the admin's scorepad): each match with what it stands at
// under its name ("1034 : 748 · Purgeri", "u tijeku", "nije počeo"); a live one in red
export function MatchTabs({tabs, value, onChange}: {tabs: MatchTab[]; value: number; onChange: (n: number) => void}) {
  return (
    <Segmented
      variant="track"
      size={50}
      label="Meč"
      asTabs={false}
      value={value}
      onChange={onChange}
      items={tabs.map((t) => ({
        key: t.number,
        label: (
          <Box component="span" sx={{minWidth: 0, maxWidth: "100%", display: "flex", flexDirection: "column", alignItems: "center", gap: "1px", lineHeight: 1.2}}>
            <Box component="span" sx={{fontSize: 15, color: color.ink}}>
              Meč {t.number}
            </Box>
            <Box component="span" sx={{maxWidth: "100%", fontSize: 12, fontWeight: 600, color: t.live ? color.red : color.muted, ...ellipsis, ...tabular}}>
              {t.sub}
            </Box>
          </Box>
        ),
      }))}
    />
  );
}
