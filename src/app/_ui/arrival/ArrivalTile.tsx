"use client";

import {color, font, shadow} from "@/app/_styles/tokens";
import {ellipsis} from "@/app/_ui/sp";
import {Box} from "@mui/material";
import React from "react";

// One count above a table of teams on the night (Claude Design "Potvrda dolaska" AD1, "Ekipe večeri" K1): a tinted
// square with an icon, the number and what it counts (Tu, Nije potvrdilo, …)
export default function ArrivalTile({icon, value, label, tone, ink = color.navy}: {icon: React.ReactNode; value: string | number; label: string; tone?: string; ink?: string}) {
  return (
    <Box sx={{flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: "12px", p: "14px 16px", borderRadius: "20px", background: color.white, boxShadow: shadow.card}}>
      <Box aria-hidden sx={{flex: "none", width: 40, height: 40, borderRadius: "12px", background: tone ?? color.paper, color: ink, display: "flex", alignItems: "center", justifyContent: "center", "& svg": {fontSize: 22}}}>
        {icon}
      </Box>
      <Box sx={{minWidth: 0, display: "flex", flexDirection: "column"}}>
        <Box component="span" sx={{fontFamily: font.display, fontSize: 24, fontWeight: 800, lineHeight: 1.1}}>
          {value}
        </Box>
        <Box component="span" sx={{fontSize: 13, color: color.ink2, ...ellipsis}}>
          {label}
        </Box>
      </Box>
    </Box>
  );
}
