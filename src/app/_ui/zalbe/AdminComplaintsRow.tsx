"use client";

import {useAllComplaints} from "@/app/_hooks/useZalbe";
import {TransitionLink} from "@/app/_lib/viewTransitions";
import {waitingCount} from "@/app/_lib/zalbe/rules";
import {color} from "@/app/_styles/tokens";
import {buttonBase, Card} from "@/app/_ui/sp";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import MenuBookOutlinedIcon from "@mui/icons-material/MenuBookOutlined";
import {Box} from "@mui/material";
import React from "react";
import {CountBadge} from "./ZalbeParts";

// The admin's way to Žalbe on the phone (Večer, above Bilješke lige; KNJIGA_ZALBI_PLAN.md): how many complaints wait
// for an answer, as the small red circle. Nothing for whoever doesn't manage complaints.
export function AdminComplaintsRow() {
  const {rows, allowed} = useAllComplaints();
  if (!allowed) return null;
  const n = rows ? waitingCount(rows) : 0;
  return (
    <Card sx={{p: 0, overflow: "hidden", flex: "none"}}>
      <Box
        component={TransitionLink}
        href="/zalbe"
        sx={{...buttonBase, display: "flex", alignItems: "center", gap: "12px", p: "11px 16px", textDecoration: "none", color: color.ink}}
      >
        <Box component="span" aria-hidden sx={{width: 40, height: 40, flex: "none", borderRadius: "12px", background: color.cream, color: color.navy, display: "flex", alignItems: "center", justifyContent: "center", "& svg": {fontSize: 22}}}>
          <MenuBookOutlinedIcon />
        </Box>
        <Box component="span" sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px"}}>
          <Box component="strong" sx={{fontSize: 15, fontWeight: 700}}>
            Žalbe / prijedlozi
          </Box>
          <Box component="span" sx={{fontSize: 13, color: color.muted}}>
            {!rows ? "Žalbe igrača" : n > 0 ? `${n} čeka odgovor` : "Nijedna ne čeka odgovor"}
          </Box>
        </Box>
        {n > 0 && <CountBadge n={n} label={`${n} čeka odgovor`} />}
        <ChevronRightRoundedIcon aria-hidden sx={{fontSize: 22, color: color.faint}} />
      </Box>
    </Card>
  );
}
