"use client";

import {color, tint} from "@/app/_styles/tokens";
import {buttonBase} from "@/app/_ui/sp";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import RemoveRoundedIcon from "@mui/icons-material/RemoveRounded";
import {Box} from "@mui/material";

// Novo kolo's POPIS VEČERI on a night for selected teams (Claude Design "Ekipe večeri" K2, DECISIONS 147): Na popisu with
// Makni, or Izvan popisa with Dodaj; the change counts from the next Kolo
export default function NightListCell({listed, team, onSet}: {listed: boolean; team: string; onSet: (on: boolean) => void}) {
  const action = listed ? "Makni s popisa večeri" : "Dodaj na popis večeri";
  return (
    <Box component="span" sx={{display: "flex", alignItems: "center", gap: "8px", minWidth: 0}}>
      <Box component="span" sx={{minWidth: 96, fontSize: 13.5, fontWeight: 700, color: listed ? color.ink : color.muted}}>
        {listed ? "Na popisu" : "Izvan popisa"}
      </Box>
      <Box
        component="button"
        type="button"
        onClick={() => onSet(!listed)}
        aria-label={`${action}: ${team}`}
        title={action}
        sx={{
          ...buttonBase,
          flex: "none",
          height: 30,
          display: "inline-flex",
          alignItems: "center",
          gap: "4px",
          pl: "8px",
          pr: "11px",
          borderRadius: "9px",
          border: `1px solid ${listed ? tint.navy[18] : color.navy}`,
          background: listed ? color.white : color.navy,
          color: listed ? color.ink2 : color.white,
          fontSize: 13,
          fontWeight: 700,
          whiteSpace: "nowrap",
          "& svg": {fontSize: 16, flex: "none"},
        }}
      >
        {listed ? <RemoveRoundedIcon aria-hidden /> : <AddRoundedIcon aria-hidden />}
        {listed ? "Makni" : "Dodaj"}
      </Box>
    </Box>
  );
}
