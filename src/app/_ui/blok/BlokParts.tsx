"use client";

import type {BlokSeriesRow, BlokSideView, SayingView} from "@/app/_interfaces/blok";
import {forSide, type Pair} from "@/app/_lib/blok/rules";
import {SAYING_BOX, SAYING_LINE_HEIGHT, sayingAuthor, sayingStep} from "@/app/_lib/blok/saying";
import {pairName, settingsLabel, shortDate, sideInitials, tallyLeader} from "@/app/_lib/blok/view";
import {TransitionLink} from "@/app/_lib/viewTransitions";
import {color, font, shadow, teamColor, teamOnNavy, tint} from "@/app/_styles/tokens";
import {buttonBase, ellipsis, FitText, rowFocus, tabular} from "@/app/_ui/sp";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import {Box, SxProps, Theme} from "@mui/material";
import React from "react";

// The pieces of Trešeta blok's screens (Bela's canvas "Belatronika — navigacija", page Bela blok): the serija rows, the navy card
// of the unfinished partija, Izreka dana, the two big choices and the small "not rated" line.

// the side tints of the canvas: green for the viewer's side (left), red for the other
export const SIDE_BG = [tint.green[13], tint.red[13]] as const;

// "Partije iz Bloka ne ulaze u rejting." (once a screen, note "ideja")
export function NotRatedNote({text = "Partije iz Bloka ne ulaze u rejting.", sx}: {text?: string; sx?: SxProps<Theme>}) {
  return (
    <Box component="p" sx={{m: 0, display: "flex", alignItems: "center", justifyContent: "center", gap: "6px", fontSize: 12, color: color.muted, ...(sx as object)}}>
      <InfoOutlinedIcon aria-hidden sx={{fontSize: 15}} />
      {text}
    </Box>
  );
}

// Two overlapping circles with the sides' initials (Mi Vi, DA ZA), the viewer's side first
export function SidePair({sides, size = 34}: {sides: Pair<BlokSideView>; size?: number}) {
  return (
    <Box component="span" aria-hidden sx={{display: "flex", flex: "none"}}>
      {sides.map((s, i) => (
        <Box
          key={i}
          component="span"
          sx={{
            width: size,
            height: size,
            borderRadius: "50%",
            border: `2px solid ${color.white}`,
            ml: i ? "-10px" : 0,
            background: SIDE_BG[i],
            color: teamColor[i],
            fontSize: 12,
            fontWeight: 700,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            overflow: "hidden",
          }}
        >
          {s.photoUrl ? <Box component="img" src={s.photoUrl} alt="" sx={{width: "100%", height: "100%", objectFit: "cover"}} /> : sideInitials(s.name)}
        </Box>
      ))}
    </Box>
  );
}

// "7 : 5": the side ahead in its colour, the other in ink (BlokDvoboji)
export function TallyNumbers({tally, size = 26}: {tally: Pair<number>; size?: number}) {
  const lead = tallyLeader(tally);
  return (
    <Box component="span" sx={{fontFamily: font.display, fontSize: size, fontWeight: 800, letterSpacing: "-.02em", ...tabular, flex: "none"}}>
      <Box component="span" sx={{color: lead === 0 ? teamColor[0] : color.ink}}>
        {tally[0]}
      </Box>
      <Box component="span" sx={{color: color.faint}}>
        {" : "}
      </Box>
      <Box component="span" sx={{color: lead === 1 ? teamColor[1] : color.ink}}>
        {tally[1]}
      </Box>
    </Box>
  );
}

// the row's sides and numbers as the viewer sees them (their own side first)
export function seenRow(r: BlokSeriesRow) {
  const sides = forSide(r.sides, r.viewerSide);
  const tally = forSide(r.tally, r.viewerSide);
  const open = r.open ? forSide(r.open.score, r.viewerSide) : null;
  return {sides, tally, open, names: pairName([sides[0].name, sides[1].name])};
}

// A serija in Serije (BlokDvoboji): the sides, its date · target · zvanja, the tally, and under it the unfinished
// partija's score
export function SeriesRowCard({row, href, now}: {row: BlokSeriesRow; href: string; now?: Date}) {
  const {sides, tally, open, names} = seenRow(row);
  const line = `${shortDate(new Date(row.lastPlayedAt), now)} · ${settingsLabel(row.target, row.declarations)}`;
  return (
    <Box
      component={TransitionLink}
      href={href}
      aria-label={`${names}, ${tally[0]} : ${tally[1]}${open ? `, partija u tijeku ${open[0]} : ${open[1]}` : ""}`}
      sx={{flex: "none", background: color.white, borderRadius: "20px", boxShadow: shadow.card, display: "flex", alignItems: "center", gap: "12px", p: "14px 16px", textDecoration: "none", color: color.ink, "&:active": {background: color.paper2}, "&:focus-visible": rowFocus}}
    >
      <SidePair sides={sides} />
      <Box component="span" sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px"}}>
        <Box component="strong" sx={{fontSize: 16, lineHeight: 1.25, overflowWrap: "anywhere"}}>
          {names}
        </Box>
        <Box component="span" sx={{fontSize: 13, color: color.muted, ...ellipsis}}>
          {line}
        </Box>
      </Box>
      <Box component="span" sx={{display: "flex", flexDirection: "column", alignItems: "flex-end", flex: "none"}}>
        <TallyNumbers tally={tally} />
        {open && (
          <Box component="span" sx={{fontSize: 12, fontWeight: 600, color: color.faint, ...tabular}}>
            {open[0]} : {open[1]}
          </Box>
        )}
      </Box>
    </Box>
  );
}

// The unfinished partija on top of Blok (BlokDvoboji, answer 43): its settings and igra, both sides with their tally and
// the serija's points, the big running score, Nastavi
export function OpenGameCard({row, href}: {row: BlokSeriesRow; href: string}) {
  const {sides, tally, open} = seenRow(row);
  const points = forSide(row.points, row.viewerSide);
  if (!row.open || !open) return null;
  return (
    <Box
      component="section"
      aria-label={`Nedovršena partija, ${sides[0].name} ${open[0]} : ${sides[1].name} ${open[1]}`}
      sx={{flex: "none", background: color.navy, color: color.white, borderRadius: "24px", p: "18px 20px", display: "flex", flexDirection: "column", gap: "12px"}}
    >
      <Box sx={{display: "flex", justifyContent: "space-between", alignItems: "center"}}>
        <Box component="span" sx={{fontSize: 12, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: tint.creamOnNavy[80]}}>
          {settingsLabel(row.target, row.declarations)}
        </Box>
        <Box component="span" sx={{fontSize: 12, fontWeight: 700, background: tint.creamOnNavy[16], color: color.cream, p: "4px 9px", borderRadius: "10px"}}>
          {row.open.hands + 1}. IGRA
        </Box>
      </Box>
      {([0, 1] as const).map((i) => (
        <Box key={i} sx={{display: "flex", alignItems: "center", gap: "14px"}}>
          <Box component="span" aria-hidden sx={{width: 48, height: 48, flex: "none", borderRadius: "50%", background: i === 0 ? color.sideGreen : color.sideRed, color: teamColor[i], fontSize: 13, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center"}}>
            {sideInitials(sides[i].name)}
          </Box>
          <Box component="span" sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px"}}>
            {/* the side's name in three steps (FitText) */}
            <FitText sx={{fontSize: 18, fontWeight: 700}}>{sides[i].name}</FitText>
            <Box component="span" sx={{display: "flex", alignItems: "center", gap: "4px"}}>
              <Box component="i" aria-hidden sx={{width: 8, height: 8, borderRadius: "50%", background: teamOnNavy[i], display: "block"}} />
              <Box component="b" sx={{fontFamily: font.display, fontWeight: 800, fontSize: 14, color: teamOnNavy[i], ...tabular}}>
                {tally[i]}
              </Box>
              <Box component="span" sx={{fontSize: 14, fontWeight: 600, color: tint.white[62], ml: "6px", ...tabular}}>
                {points[i]}
              </Box>
            </Box>
          </Box>
          <Box component="span" sx={{fontFamily: font.display, fontWeight: 800, fontSize: 44, lineHeight: 0.95, color: teamOnNavy[i], ...tabular}}>
            {open[i]}
          </Box>
        </Box>
      ))}
      <Box
        component={TransitionLink}
        href={href}
        sx={{height: 56, borderRadius: "28px", background: color.white, color: color.ink, fontWeight: 700, fontSize: 17, display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", textDecoration: "none", "&:active": {background: color.creamPressed}, "&:focus-visible": {outline: `3px solid ${color.cream}`, outlineOffset: "2px"}}}
      >
        Nastavi
        <ChevronRightRoundedIcon aria-hidden />
      </Box>
    </Box>
  );
}

// Treseta's suits (Bela: Herc, Karo, Pik, Tref with their card pictures). SUIT_IMAGE: a suit's picture in public/blok,
// once there is one; until then SuitMark draws the suit's name in a tile of the same height.
export const SUIT_NAME: Record<SayingView["suit"], string> = {SPADE: "Špade", KOPE: "Kope", BATE: "Bate", DINARI: "Dinari"};
export const SUIT_IMAGE: Partial<Record<SayingView["suit"], string>> = {};

export function SuitMark({suit, height}: {suit: SayingView["suit"]; height: number}) {
  const src = SUIT_IMAGE[suit];
  if (src) return <Box component="img" src={src} alt="" sx={{height, width: "auto", flex: "none", display: "block"}} />;
  return (
    <Box
      component="span"
      aria-hidden
      sx={{height, width: height * 0.72, flex: "none", boxSizing: "border-box", borderRadius: "8px", border: `2px solid ${color.navy}`, background: color.cream, color: color.navy, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: font.display, fontWeight: 800, fontSize: Math.round(height * 0.32)}}
    >
      {SUIT_NAME[suit].slice(0, 1)}
    </Box>
  );
}

// Izreka dana (option B of the user's 9.12. proposals, DECISIONS 144): the saying, smaller in steps by its length
// (sayingStep), in a box that is always as high, so the card never jumps from one day to the next; under it the author,
// or "@anonimni igrač"; and the suit, big, turned and cut by the card's bottom right corner. The saying stops left of
// the suit. + for a logged-in player (answer 41). Nova izreka shows the same card as its preview.
// Each suit's picture has its own size and turn (the user, 9.12.): pik and tref are tall and narrow. Treseta: Bela's
// sizes for the suits until Treseta has pictures of its own (Kope as herc, Dinari as karo, Špade as pik, Bate as tref);
// until then the suit is SuitMark's tile, turned in the corner as the picture would be.
const BIG_SUIT: Record<SayingView["suit"], {height: number; right: number; bottom: number; turn: number}> = {
  KOPE: {height: 84, right: -14, bottom: -19, turn: -12},
  DINARI: {height: 93, right: -14, bottom: -22, turn: -12},
  SPADE: {height: 102, right: -8, bottom: -32, turn: -20},
  BATE: {height: 103, right: -4, bottom: -30, turn: -20},
};
// the room the saying leaves on its right for the suit
const SAYING_SUIT_ROOM = 62;

export function SayingCard({saying, addHref}: {saying: SayingView; addHref: string | null}) {
  const step = sayingStep(saying.text.length);
  const big = BIG_SUIT[saying.suit];
  return (
    <Box component="section" aria-label="Izreka dana" sx={{flex: "none", position: "relative", overflow: "hidden", background: color.white, borderRadius: "24px", boxShadow: shadow.card, boxSizing: "border-box", p: "14px 20px", display: "flex", flexDirection: "column", gap: "6px"}}>
      <Box sx={{position: "relative", zIndex: 1, display: "flex", alignItems: "center", justifyContent: "space-between", minHeight: 24}}>
        <Box component="h2" sx={{m: 0, fontSize: 12, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: color.muted}}>
          Izreka dana
        </Box>
        {addHref && (
          <Box
            component={TransitionLink}
            href={addHref}
            aria-label="Dodaj svoju izreku"
            sx={{width: 44, height: 44, m: "-10px -8px -10px 0", borderRadius: "50%", background: color.paper, color: color.navy, display: "flex", alignItems: "center", justifyContent: "center", "&:focus-visible": rowFocus}}
          >
            <AddRoundedIcon />
          </Box>
        )}
      </Box>
      <Box sx={{position: "relative", zIndex: 1, height: SAYING_BOX, pr: `${SAYING_SUIT_ROOM}px`, display: "flex", alignItems: "center"}}>
        <Box component="p" sx={{m: 0, width: "100%", fontFamily: font.display, fontWeight: 800, fontSize: step.size, lineHeight: SAYING_LINE_HEIGHT, overflowWrap: "anywhere"}}>
          „{saying.text || "…"}”
        </Box>
      </Box>
      <Box component="span" sx={{position: "relative", zIndex: 1, height: 24, display: "flex", alignItems: "flex-end", pr: `${SAYING_SUIT_ROOM}px`, fontSize: 14, fontWeight: 600, lineHeight: "21px", color: color.muted, overflowWrap: "anywhere"}}>
        {sayingAuthor(saying.username)}
      </Box>
      <Box aria-hidden sx={{position: "absolute", right: big.right, bottom: big.bottom, display: "block", transform: `rotate(${big.turn}deg)`}}>
        <SuitMark suit={saying.suit} height={big.height} />
      </Box>
    </Box>
  );
}

// One of the two kinds of serija (BlokPrazno, BlokNova): an icon tile, a title and a line; a link or a button
export function ChoiceCard({
  icon,
  iconBg,
  iconInk = color.ink,
  title,
  text,
  href,
  onClick,
  chevron = false,
}: {
  icon: React.ReactNode;
  iconBg: string;
  iconInk?: string;
  title: string;
  text: string;
  href?: string;
  onClick?: () => void;
  chevron?: boolean;
}) {
  const body = (
    <>
      <Box component="span" aria-hidden sx={{width: 52, height: 52, flex: "none", borderRadius: "16px", background: iconBg, color: iconInk, display: "flex", alignItems: "center", justifyContent: "center", "& svg": {fontSize: 26}}}>
        {icon}
      </Box>
      <Box component="span" sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "3px", textAlign: "left"}}>
        <Box component="strong" sx={{fontSize: 17}}>
          {title}
        </Box>
        <Box component="span" sx={{fontSize: 13, lineHeight: 1.35, color: color.muted}}>
          {text}
        </Box>
      </Box>
      {chevron && <ChevronRightRoundedIcon aria-hidden sx={{color: color.faint}} />}
    </>
  );
  const sx = {...buttonBase, flex: "none", width: "100%", borderRadius: "22px", background: color.white, boxShadow: shadow.raised, p: "18px", display: "flex", alignItems: "center", gap: "14px", color: color.ink, textDecoration: "none", "&:active": {background: color.paper2}, "&:focus-visible": rowFocus} as const;
  return href ? (
    <Box component={TransitionLink} href={href} sx={sx}>
      {body}
    </Box>
  ) : (
    <Box component="button" type="button" onClick={onClick} sx={sx}>
      {body}
    </Box>
  );
}

// "Mi·Vi" in its two colours (the Mi · Vi tile)
export function MiViMark({size = 16}: {size?: number}) {
  return (
    <Box component="span" sx={{fontFamily: font.display, fontWeight: 800, fontSize: size}}>
      <Box component="span" sx={{color: teamColor[0]}}>
        Mi
      </Box>
      <Box component="span" sx={{color: color.faint}}>
        ·
      </Box>
      <Box component="span" sx={{color: teamColor[1]}}>
        Vi
      </Box>
    </Box>
  );
}

// the drawing on Blok's first screen: a Mi · Vi score sheet on a cream card behind it (BlokPrazno)
export function ScoreSheetDrawing() {
  const cols = {display: "grid", gridTemplateColumns: "1fr 1fr", textAlign: "center"} as const;
  return (
    <Box aria-hidden sx={{position: "relative", width: 140, height: 140}}>
      <Box sx={{position: "absolute", left: 8, top: 16, width: 92, height: 118, borderRadius: "14px", background: color.cream, transform: "rotate(-8deg)"}} />
      <Box sx={{position: "absolute", left: 36, top: 6, width: 96, height: 124, borderRadius: "14px", background: color.white, boxShadow: shadow.photo, p: "11px 10px 10px", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: "6px", ...tabular}}>
        <Box sx={{...cols, fontSize: 10, fontWeight: 800, letterSpacing: ".04em", pb: "5px", borderBottom: `1px solid ${tint.navy[20]}`}}>
          <Box component="span" sx={{color: color.green}}>
            MI
          </Box>
          <Box component="span" sx={{color: color.red}}>
            VI
          </Box>
        </Box>
        <Box sx={{...cols, flex: 1, gridAutoRows: "min-content", rowGap: "4px", fontSize: 10, lineHeight: 1.2, color: color.ink2}}>
          {/* Treseta's hands (Bela: 162 : 0, 40 : 122, 92 : 90) */}
          {[7, 4, 5, 6, 11, 0].map((n, i) => (
            <span key={i}>{n}</span>
          ))}
        </Box>
        <Box sx={{...cols, fontFamily: font.display, fontSize: 13, fontWeight: 800, lineHeight: 1, pt: "5px", borderTop: `1px solid ${tint.navy[20]}`}}>
          <Box component="span" sx={{color: color.green}}>
            23
          </Box>
          <Box component="span" sx={{color: color.red}}>
            10
          </Box>
        </Box>
      </Box>
    </Box>
  );
}
