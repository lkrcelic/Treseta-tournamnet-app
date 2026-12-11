"use client";

import type {TeamChipView} from "@/app/_lib/ui/teamTag";
import {color, tint} from "@/app/_styles/tokens";
import {Box} from "@mui/material";
import React from "react";

// The small tag beside a team's name on the admin's lists: Zabrana in red, Neaktivna or an arrival in grey, Tu in
// green (teamTag, roundTeamChips). title: what a hover says.
export type TeamChip = TeamChipView;

export default function TeamChipBadge({chip}: {chip: TeamChip}) {
  const tone = chip.tone === "red" ? {background: tint.red[10], color: color.red} : chip.tone === "green" ? {background: tint.green[12], color: color.green} : {background: color.paper, color: color.muted};
  return (
    <Box
      component="span"
      title={chip.title}
      sx={{height: 22, px: "8px", borderRadius: "11px", ...tone, fontSize: 11, fontWeight: 700, letterSpacing: ".06em", textTransform: "uppercase", display: "inline-flex", alignItems: "center", flex: "none", whiteSpace: "nowrap"}}
    >
      {chip.label}
    </Box>
  );
}
