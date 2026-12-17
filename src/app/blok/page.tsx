"use client";

import {color, font, shadow, tint} from "@/app/_styles/tokens";
import {PlayerTabPage} from "@/app/_ui/shell/PlayerTabPage";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
import {Box} from "@mui/material";
import React from "react";

// Bela blok, the player's third tab on the phone. Until package 5 of REDESIGN_PLAN.md it is a teaser (answer 10): the
// first-time screen ("Prvi put") saying Blok is coming, its two choices shown but not yet usable, nothing saved.
// Public. The computer has no Blok (answer 15) and goes to its Početna.
export default function BlokPage() {
  return (
    <PlayerTabPage tab="blok" title="Blok" desktopHref="/">
      <Box sx={{display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: "12px", p: "26px 12px 10px"}}>
        <ScoreSheet />
        <Box component="span" sx={{px: "12px", py: "5px", borderRadius: "14px", background: color.cream, color: color.navy, fontSize: 13, fontWeight: 700}}>
          Stiže uskoro
        </Box>
        <Box component="h2" sx={{m: 0, fontFamily: font.display, fontSize: 26, fontWeight: 800}}>
          Tvoj trešeta blok
        </Box>
        <Box component="p" sx={{m: 0, fontSize: 15, lineHeight: 1.45, color: color.ink2, maxWidth: 300}}>
          Upisivat ćeš partije koje igraš doma ili u kafiću. Rezultat se zbraja dok ne stisneš Restart.
        </Box>
      </Box>

      <Choice
        icon={
          <Box component="span" sx={{fontFamily: font.display, fontWeight: 800, fontSize: 16}}>
            <Box component="span" sx={{color: color.green}}>
              Mi
            </Box>
            <Box component="span" sx={{color: color.faint}}>
              ·
            </Box>
            <Box component="span" sx={{color: color.red}}>
              Vi
            </Box>
          </Box>
        }
        iconBg={color.paper}
        title="Mi protiv Vi"
        text="Brzo, bez imena. Za stol doma."
      />
      <Choice icon={<GroupsRoundedIcon />} iconBg={color.navy} iconInk={color.white} title="S ekipama iz aplikacije" text="Tvoja ekipa protiv druge. Pamti se kod svih." />

      <Box component="p" sx={{m: 0, textAlign: "center", fontSize: 12, color: color.muted}}>
        Partije iz Bloka ne ulaze u rejting.
      </Box>
    </PlayerTabPage>
  );
}

// one of the two kinds of partija, as "Prvi put" draws it; not a button until Blok is built (aria-disabled says so)
function Choice({icon, iconBg, iconInk = color.ink, title, text}: {icon: React.ReactNode; iconBg: string; iconInk?: string; title: string; text: string}) {
  return (
    <Box role="group" aria-label={title} aria-disabled="true" sx={{flex: "none", borderRadius: "22px", background: color.white, boxShadow: shadow.raised, p: "18px", display: "flex", alignItems: "center", gap: "14px", opacity: 0.6}}>
      <Box component="span" aria-hidden sx={{width: 52, height: 52, flex: "none", borderRadius: "16px", background: iconBg, color: iconInk, display: "flex", alignItems: "center", justifyContent: "center", "& svg": {fontSize: 26}}}>
        {icon}
      </Box>
      <Box component="span" sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "3px", textAlign: "left"}}>
        <Box component="strong" sx={{fontSize: 17}}>
          {title}
        </Box>
        <Box component="span" sx={{fontSize: 13, color: color.muted}}>
          {text}
        </Box>
      </Box>
    </Box>
  );
}

// the drawing on top: a Mi · Vi score sheet on a cream card behind it
function ScoreSheet() {
  const cols = {display: "grid", gridTemplateColumns: "1fr 1fr", textAlign: "center"} as const;
  return (
    <Box aria-hidden sx={{position: "relative", width: 140, height: 140}}>
      <Box sx={{position: "absolute", left: 8, top: 16, width: 92, height: 118, borderRadius: "14px", background: color.cream, transform: "rotate(-8deg)"}} />
      <Box sx={{position: "absolute", left: 36, top: 6, width: 96, height: 124, borderRadius: "14px", background: color.white, boxShadow: shadow.photo, p: "11px 10px 10px", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: "6px", fontVariantNumeric: "tabular-nums"}}>
        <Box sx={{...cols, fontSize: 10, fontWeight: 800, letterSpacing: ".04em", pb: "5px", borderBottom: `1px solid ${tint.navy[20]}`}}>
          <Box component="span" sx={{color: color.green}}>
            MI
          </Box>
          <Box component="span" sx={{color: color.red}}>
            VI
          </Box>
        </Box>
        <Box sx={{...cols, flex: 1, gridAutoRows: "min-content", rowGap: "4px", fontSize: 10, lineHeight: 1.2, color: color.ink2}}>
          {[162, 0, 40, 122, 92, 90].map((n, i) => (
            <span key={i}>{n}</span>
          ))}
        </Box>
        <Box sx={{...cols, fontFamily: font.display, fontSize: 13, fontWeight: 800, lineHeight: 1, pt: "5px", borderTop: `1px solid ${tint.navy[20]}`}}>
          <Box component="span" sx={{color: color.green}}>
            294
          </Box>
          <Box component="span" sx={{color: color.red}}>
            212
          </Box>
        </Box>
      </Box>
    </Box>
  );
}
