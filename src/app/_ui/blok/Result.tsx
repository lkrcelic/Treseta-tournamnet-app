"use client";

import type {BlokGameView} from "@/app/_interfaces/blok";
import {forSide, type Pair, type SideStats} from "@/app/_lib/blok/rules";
import {settingsLabel, sideInitials, statLead, tallyLeader, thousands} from "@/app/_lib/blok/view";
import {color, font, shadow, teamColor, tint} from "@/app/_styles/tokens";
import {tabular} from "@/app/_ui/sp";
import {count, NOUN, plural as pluralOf} from "@/app/_lib/ui/text";

// the noun alone for a number ("bodova" for 7 284)
const plural = (n: number, forms: readonly [string, string, string]) => pluralOf(n, ...forms);
import EmojiEventsRoundedIcon from "@mui/icons-material/EmojiEventsRounded";
import {Box} from "@mui/material";
import React from "react";
import {SIDE_BG} from "./BlokParts";

// What a finished partija or a serija shows (canvas BlokKraj, BlokKrajCrveni, BlokKrajUkupno, BlokDijeli): the cup,
// the sides with their big numbers, and the stats. One shape for the win screen, the image to share and the public
// result page (answer 9).

export type ResultTab = "partija" | "ukupno";

// The result as drawn, in the viewer's order (their side first): names, the big numbers, the line under each name,
// the stats and who leads (null: level, grey)
export type ResultData = {
  settings: string;
  names: Pair<string>;
  big: Pair<number>;
  sub: Pair<React.ReactNode>;
  subText: Pair<string>;
  stats: Pair<SideStats>;
  statsTitle: string;
  leader: 0 | 1 | null;
};

// the win screen's two tabs of a finished partija: Ova partija (its score) and Ukupno (the serija's tally)
export function resultOf(view: BlokGameView, tab: ResultTab): ResultData {
  const s = view.series;
  const mine = s.viewerSide;
  const names = forSide([s.sides[0].name, s.sides[1].name], mine);
  const tally = forSide(s.tally, mine);
  const points = forSide(s.points, mine);
  const settings = settingsLabel(s.target, s.declarations);
  if (tab === "partija") {
    const score = forSide(view.score, mine);
    const winner = view.winner == null ? null : view.winner === mine ? 0 : 1;
    const sub = (i: 0 | 1) => (
      <>
        <Box component="i" aria-hidden sx={{width: 7, height: 7, borderRadius: "50%", background: teamColor[i], display: "inline-block", mr: "4px"}} />
        <Box component="b" sx={{color: teamColor[i], mr: "8px"}}>
          {tally[i]}
        </Box>
        {thousands(points[i])}
      </>
    );
    return {
      settings,
      names,
      big: score,
      sub: [sub(0), sub(1)],
      subText: [`${count(tally[0], NOUN.pobjeda)}, ${thousands(points[0])} ${plural(points[0], NOUN.bod)}`, `${count(tally[1], NOUN.pobjeda)}, ${thousands(points[1])} ${plural(points[1], NOUN.bod)}`],
      stats: forSide(view.stats, mine),
      statsTitle: "Ova partija",
      leader: winner as 0 | 1 | null,
    };
  }
  const diff = points[0] - points[1];
  const sub = (i: 0 | 1) => (
    <>
      {thousands(points[i])} {plural(points[i], NOUN.bod)}
      {((i === 0 && diff > 0) || (i === 1 && diff < 0)) && (
        <Box component="b" sx={{color: color.green, ml: "6px"}}>
          +{thousands(Math.abs(diff))}
        </Box>
      )}
    </>
  );
  return {
    settings,
    names,
    big: tally,
    sub: [sub(0), sub(1)],
    subText: [`${thousands(points[0])} ${plural(points[0], NOUN.bod)}`, `${thousands(points[1])} ${plural(points[1], NOUN.bod)}`],
    stats: forSide(s.stats, mine),
    statsTitle: "Ukupno",
    leader: tallyLeader(tally),
  };
}

// the cup in its white circle, in the winner's colour (grey when level)
export function Cup({leader, size = 76}: {leader: 0 | 1 | null; size?: number}) {
  return (
    <Box aria-hidden sx={{width: size, height: size, borderRadius: "50%", background: color.white, boxShadow: shadow.cardHover, display: "flex", alignItems: "center", justifyContent: "center", color: leader == null ? color.faint : teamColor[leader], "& svg": {fontSize: size * 0.47}}}>
      <EmojiEventsRoundedIcon />
    </Box>
  );
}

// the sides with their big numbers
export function ResultSides({data, compact = false}: {data: ResultData; compact?: boolean}) {
  const big = compact ? 30 : 44;
  return (
    <Box sx={{background: color.white, borderRadius: compact ? "16px" : "22px", boxShadow: shadow.card, p: compact ? "8px 12px" : "6px 18px"}}>
      {([0, 1] as const).map((i) => {
        const ink = data.leader == null && data.statsTitle === "Ukupno" ? color.faint : teamColor[i];
        return (
          <Box key={i} sx={{display: "flex", alignItems: "center", gap: compact ? "10px" : "14px", minHeight: compact ? 54 : 74, borderTop: i ? `1px solid ${color.line}` : "none"}}>
            <Box component="span" aria-hidden sx={{width: compact ? 30 : 44, height: compact ? 30 : 44, flex: "none", borderRadius: "50%", background: SIDE_BG[i], color: teamColor[i], fontSize: compact ? 10 : 13, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center"}}>
              {sideInitials(data.names[i]).toUpperCase()}
            </Box>
            <Box sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "1px"}}>
              <Box component="span" sx={{fontSize: compact ? 14 : 18, fontWeight: 700, overflowWrap: "anywhere", lineHeight: 1.2}}>
                {data.names[i]}
              </Box>
              <Box component="span" aria-label={data.subText[i]} sx={{fontSize: compact ? 10.5 : 14, fontWeight: 600, color: color.muted, ...tabular}}>
                {data.sub[i]}
              </Box>
            </Box>
            <Box component="span" sx={{fontFamily: font.display, fontSize: big, fontWeight: 800, lineHeight: 1, color: ink, ...tabular}}>
              {data.big[i]}
            </Box>
          </Box>
        );
      })}
    </Box>
  );
}

// Treseta's stats (Bela: Zvanja · Padovi · Rušenja · Zvao adut · Štiglje, answer 20): the zvanja's points, the hands
// won 11 : 0 (Kaput) and the partije won with "s ovim dosta"
export const STAT_ROWS: {key: keyof SideStats; label: string}[] = [
  {key: "zvanja", label: "Zvanja"},
  {key: "kaput", label: "Kaput"},
  {key: "dosta", label: "S ovim dosta"},
];

// the bigger number in its side's colour, the other grey
export function ResultStats({data, compact = false, title = false}: {data: ResultData; compact?: boolean; title?: boolean}) {
  return (
    <Box component="table" sx={{width: "100%", borderCollapse: "collapse", background: color.white, borderRadius: compact ? "16px" : "22px", boxShadow: shadow.card, overflow: "hidden"}}>
      {title && (
        <Box component="caption" sx={{captionSide: "top", textAlign: "center", fontSize: compact ? 9.5 : 12, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: color.muted, pb: "4px"}}>
          {data.statsTitle}
        </Box>
      )}
      <tbody>
        {STAT_ROWS.map((st) => {
          const pair: Pair<number> = [data.stats[0][st.key], data.stats[1][st.key]];
          const lead = statLead(pair);
          const cell = (i: 0 | 1) => ({
            width: "25%",
            p: compact ? "5px 12px" : "11px 18px",
            textAlign: i === 0 ? "left" : "right",
            fontFamily: font.display,
            fontSize: compact ? 13 : 21,
            fontWeight: 800,
            color: lead == null ? color.ink2 : lead === i ? teamColor[i] : color.faint,
            ...tabular,
          });
          return (
            <Box component="tr" key={st.key} sx={{"& + tr > *": {borderTop: `1px solid ${tint.navy[7]}`}}}>
              <Box component="td" sx={cell(0)}>
                {pair[0]}
              </Box>
              <Box component="th" scope="row" sx={{fontSize: compact ? 10.5 : 14, fontWeight: 600, color: color.ink, textAlign: "center"}}>
                {st.label}
              </Box>
              <Box component="td" sx={cell(1)}>
                {pair[1]}
              </Box>
            </Box>
          );
        })}
      </tbody>
    </Box>
  );
}
