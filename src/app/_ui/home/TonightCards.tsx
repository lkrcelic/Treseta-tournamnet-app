"use client";

import {color, font, shadow} from "@/app/_styles/tokens";
import EventRoundedIcon from "@mui/icons-material/EventRounded";
import {Box} from "@mui/material";
import React from "react";

// The Kolo's words of a table's card and a quiet card for "nothing coming". Početna's cards between tables (Sljedeći
// stol, Ovo kolo pauzirate…) are its blue card (BlueCard.tsx, DECISIONS 117).

// "Kolo 1/3": which of the place's published Kola tonight it is
export const koloLabel = ([k, n]: [number, number]) => `Kolo ${k}/${n}`;

// A white card with a cream icon, a title and a line (card 17 Nema zakazane večeri, and Turniri's Nema nadolazećih
// turnira)
export function QuietCard({title, text, icon = <EventRoundedIcon />}: {title: string; text: string; icon?: React.ReactNode}) {
  return (
    <Box component="section" aria-label={title} sx={{flex: "none", borderRadius: "24px", background: color.white, boxShadow: shadow.raised, p: "20px 22px", display: "flex", gap: "14px", alignItems: "center"}}>
      <Box component="span" aria-hidden sx={{width: 52, height: 52, flex: "none", borderRadius: "16px", background: color.cream, color: color.navy, display: "flex", alignItems: "center", justifyContent: "center", "& svg": {fontSize: 28}}}>
        {icon}
      </Box>
      <Box sx={{display: "flex", flexDirection: "column", gap: "4px", minWidth: 0}}>
        <Box component="h2" sx={{m: 0, fontFamily: font.display, fontSize: 20, fontWeight: 800, lineHeight: 1.15, color: color.ink}}>
          {title}
        </Box>
        <Box component="span" sx={{fontSize: 14, lineHeight: 1.45, color: color.muted}}>
          {text}
        </Box>
      </Box>
    </Box>
  );
}

