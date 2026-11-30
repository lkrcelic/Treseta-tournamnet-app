"use client";

import {shareLink} from "@/app/burza/ui/BurzaParts";
import {color, tint} from "@/app/_styles/tokens";
import {buttonBase, visuallyHidden} from "@/app/_ui/sp";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import LinkRoundedIcon from "@mui/icons-material/LinkRounded";
import ShareRoundedIcon from "@mui/icons-material/ShareRounded";
import {Box} from "@mui/material";
import React, {useState} from "react";

// "Pozovi društvo" on a blue card of Početna ("Belatronika — navigacija" PocS2, answers 31–32): Podijeli turnir / ligu
// (the phone's share sheet, or the link copied where there is none) and Kopiraj poveznicu. path: the competition's page
// ("/turniri/7"); the card around it may be a link, so a tap here stays here. Sizes as 01 A draws the box (50 px
// buttons, the copy button outlined in cream).
export function InviteBox({path, what, title, text}: {path: string; what: "turnir" | "ligu"; title: string; text: string}) {
  const [copied, setCopied] = useState(false);
  const url = () => `${window.location.origin}${path}`;
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url());
    } catch {
      window.prompt("Kopiraj poveznicu:", url());
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };
  return (
    <Box component="section" aria-label="Pozovi društvo" onClick={stop} onKeyDown={stop} sx={{position: "relative", display: "flex", flexDirection: "column", gap: "10px", p: "14px", borderRadius: "18px", background: tint.creamOnNavy[16], cursor: "default"}}>
      <Box component="h3" sx={{m: 0, fontSize: 12.5, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase", color: color.cream}}>
        Pozovi društvo
      </Box>
      <Box sx={{display: "flex", gap: "8px"}}>
        <Box
          component="button"
          type="button"
          onClick={async () => {
            if ((await shareLink(url(), title, text)) === "copied") {
              setCopied(true);
              window.setTimeout(() => setCopied(false), 2000);
            }
          }}
          sx={{...buttonBase, flex: 1, minWidth: 0, height: 50, borderRadius: "16px", background: color.white, color: color.navy, display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", fontSize: 16, fontWeight: 700, "& svg": {fontSize: 22}}}
        >
          <ShareRoundedIcon aria-hidden />
          Podijeli {what}
        </Box>
        <Box
          component="button"
          type="button"
          onClick={copy}
          aria-label={copied ? "Poveznica je kopirana" : "Kopiraj poveznicu"}
          sx={{...buttonBase, width: 50, height: 50, flex: "none", borderRadius: "14px", color: color.cream, boxShadow: `inset 0 0 0 1.5px ${color.cream}`, display: "flex", alignItems: "center", justifyContent: "center", "& svg": {fontSize: 22}}}
        >
          {copied ? <CheckRoundedIcon aria-hidden /> : <LinkRoundedIcon aria-hidden />}
        </Box>
      </Box>
      {/* the live region is always there (one that appears with its text isn't read out); empty, it takes no room, and
          the box is its positioned parent, so on a card far along the swipe it doesn't widen the page */}
      <Box component="span" role="status" sx={copied ? {fontSize: 13, color: color.cream} : visuallyHidden}>
        {copied ? "Poveznica je kopirana." : ""}
      </Box>
    </Box>
  );
}
