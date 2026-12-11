"use client";

import {arrivalAction, ArrivalState} from "@/app/_lib/ui/teamTag";
import {color, tint} from "@/app/_styles/tokens";
import {buttonBase} from "@/app/_ui/sp";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import LogoutRoundedIcon from "@mui/icons-material/LogoutRounded";
import UndoRoundedIcon from "@mui/icons-material/UndoRounded";
import {Box} from "@mui/material";
import React from "react";

const ICON = {none: CheckRoundedIcon, here: LogoutRoundedIcon, left: UndoRoundedIcon} as const;

// Akcija beside Dolazak (Claude Design "Ekipe večeri" K1, DECISIONS 146): the one button that walks a team's arrival
// on, Potvrdi dolazak (navy) → Otišli → Vrati ekipu (white). onSet gets what the team becomes (here or not).
// disabledTitle: why it can't be pressed (a banned team can't come).
export default function ArrivalAction({state, team, onSet, disabledTitle}: {state: ArrivalState; team: string; onSet: (here: boolean) => void; disabledTitle?: string}) {
  const action = arrivalAction(state);
  const Icon = ICON[state];
  const filled = state === "none";
  return (
    <Box
      component="button"
      type="button"
      onClick={() => onSet(action.here)}
      disabled={disabledTitle != null}
      title={disabledTitle ?? action.title}
      aria-label={`${action.label}: ${team}`}
      sx={{
        ...buttonBase,
        height: 34,
        display: "inline-flex",
        alignItems: "center",
        gap: "5px",
        pl: "9px",
        pr: "12px",
        borderRadius: "10px",
        border: `1px solid ${filled ? color.navy : tint.navy[25]}`,
        background: filled ? color.navy : color.white,
        color: filled ? color.white : color.navy,
        fontSize: 14,
        fontWeight: 700,
        whiteSpace: "nowrap",
        "& svg": {fontSize: 18, flex: "none"},
        "&:disabled": {opacity: 0.4, cursor: "default"},
      }}
    >
      <Icon aria-hidden />
      {action.label}
    </Box>
  );
}
