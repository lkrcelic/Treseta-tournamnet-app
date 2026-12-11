"use client";

import {ArrivalStatusView} from "@/app/_lib/ui/teamTag";
import {color} from "@/app/_styles/tokens";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import LogoutRoundedIcon from "@mui/icons-material/LogoutRounded";
import RadioButtonUncheckedRoundedIcon from "@mui/icons-material/RadioButtonUncheckedRounded";
import {Box} from "@mui/material";
import React from "react";

const INK = {here: color.green, none: color.muted, left: color.red} as const;
const ICON = {here: CheckCircleRoundedIcon, none: RadioButtonUncheckedRoundedIcon, left: LogoutRoundedIcon} as const;

// Dolazak in a table of teams (Claude Design "Ekipe večeri" K1, DECISIONS 146): plain coloured text with an icon and
// always a time, ✓ Tu · 18:42 in green, ○ Nije potvrdila in grey, Otišla · 21:12 in red. Only the button beside it
// changes it; a hover says who did.
export default function ArrivalStatus({status}: {status: ArrivalStatusView}) {
  const Icon = ICON[status.state];
  return (
    <Box
      component="span"
      title={status.title}
      sx={{display: "inline-flex", alignItems: "center", gap: "5px", minHeight: 30, fontSize: 13, fontWeight: 700, whiteSpace: "nowrap", color: INK[status.state], "& svg": {fontSize: 16, flex: "none"}}}
    >
      <Icon aria-hidden />
      {status.label}
    </Box>
  );
}
