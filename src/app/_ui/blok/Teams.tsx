"use client";

import type {BlokTeamView} from "@/app/_interfaces/blok";
import {sideInitials} from "@/app/_lib/blok/view";
import {count, matchesQuery, NOUN} from "@/app/_lib/ui/text";
import {color, shadow, teamColor, tint} from "@/app/_styles/tokens";
import {buttonBase, ellipsis, EmptyState, rowFocus, SearchInput} from "@/app/_ui/sp";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import {Box} from "@mui/material";
import React, {useState} from "react";
import {SIDE_BG} from "./BlokParts";

// Ekipe iz aplikacije's lists (canvas BlokEkipe, BlokEkipe2, BlokEkipe3): a search, the first row that adds (Kreiraj
// ekipu, or Pozovi protivnike), then the teams with their players and how they stand against the viewer's team in Blok.

export function TeamList({
  label,
  placeholder,
  side,
  teams,
  picked,
  sub,
  first,
  onPick,
}: {
  label: string;
  placeholder: string;
  // 0: the viewer's teams (green), 1: the opponents (red)
  side: 0 | 1;
  teams: BlokTeamView[];
  picked: number | null;
  // the line under a team's name
  sub: (t: BlokTeamView) => string;
  first: {title: string; text: string; onClick: () => void};
  onPick: (t: BlokTeamView) => void;
}) {
  const [query, setQuery] = useState("");
  const shown = teams.filter((t) => matchesQuery(t.name, query));
  const row = {...buttonBase, width: "100%", minHeight: 64, display: "flex", alignItems: "center", gap: "12px", p: "10px 16px", textAlign: "left", color: color.ink, borderTop: `1px solid ${color.line}`, "&:focus-visible": rowFocus} as const;
  return (
    <>
      <SearchInput variant="white" height={48} placeholder={placeholder} aria-label={placeholder} value={query} onChange={(e) => setQuery(e.target.value)} onClear={() => setQuery("")} sx={{flex: "none"}} />
      {/* the list scrolls inside the screen, under Tko igra and the search (BlokEkipe2) */}
      <Box
        component="ul"
        aria-label={label}
        sx={{flex: "0 1 auto", minHeight: 0, overflowY: "auto", overscrollBehavior: "contain", listStyle: "none", m: 0, p: 0, background: color.white, borderRadius: "22px", boxShadow: shadow.card, "& > li:first-of-type > button": {borderTop: "none"}}}
      >
        <Box component="li">
          <Box component="button" type="button" onClick={first.onClick} sx={row}>
            <Box component="span" aria-hidden sx={{width: 40, height: 40, flex: "none", borderRadius: "50%", border: `1.5px dashed ${tint.navy[35]}`, color: color.navy, display: "flex", alignItems: "center", justifyContent: "center"}}>
              <AddRoundedIcon />
            </Box>
            <Box component="span" sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column"}}>
              <Box component="strong" sx={{fontSize: 16, color: color.navy}}>
                {first.title}
              </Box>
              <Box component="span" sx={{fontSize: 13, color: color.muted}}>
                {first.text}
              </Box>
            </Box>
            <ChevronRightRoundedIcon aria-hidden sx={{color: color.faint}} />
          </Box>
        </Box>
        {shown.map((t) => {
          const on = picked === t.id;
          return (
            <Box component="li" key={t.id}>
              <Box component="button" type="button" aria-pressed={on} onClick={() => onPick(t)} sx={{...row, background: on ? color.cream2 : "transparent"}}>
                <Box component="span" aria-hidden sx={{width: 40, height: 40, flex: "none", borderRadius: "50%", background: SIDE_BG[side], color: teamColor[side], fontSize: 13, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden"}}>
                  {t.photoUrl ? <Box component="img" src={t.photoUrl} alt="" sx={{width: "100%", height: "100%", objectFit: "cover"}} /> : sideInitials(t.name)}
                </Box>
                <Box component="span" sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column"}}>
                  <Box component="strong" sx={{fontSize: 16, ...ellipsis}}>
                    {t.name}
                  </Box>
                  <Box component="span" sx={{fontSize: 13, color: color.muted}}>
                    {sub(t)}
                  </Box>
                </Box>
                {on && <CheckRoundedIcon aria-hidden sx={{color: color.green}} />}
              </Box>
            </Box>
          );
        })}
      </Box>
      {shown.length === 0 && query.trim() && <EmptyState>Nijedna ekipa ne odgovara traženju.</EmptyState>}
    </>
  );
}

export const playersLine = (t: BlokTeamView) => count(t.players, NOUN.igrač);
