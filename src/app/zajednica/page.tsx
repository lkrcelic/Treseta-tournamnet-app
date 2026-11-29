"use client";

import {KindPicker} from "@/app/burza/ui/BurzaParts";
import useCan from "@/app/_hooks/useCan";
import {useMyRating} from "@/app/_hooks/useRatings";
import {TransitionLink, useTransitionRouter} from "@/app/_lib/viewTransitions";
import useAuthStore from "@/app/_store/authStore";
import {color, tint} from "@/app/_styles/tokens";
import {PlayerTabPage} from "@/app/_ui/shell/PlayerTabPage";
import {buttonBase, Card} from "@/app/_ui/sp";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import GroupsOutlinedIcon from "@mui/icons-material/GroupsOutlined";
import LeaderboardRoundedIcon from "@mui/icons-material/LeaderboardRounded";
import PersonOutlineRoundedIcon from "@mui/icons-material/PersonOutlineRounded";
import PlaceOutlinedIcon from "@mui/icons-material/PlaceOutlined";
import {Box} from "@mui/material";
import React, {useState} from "react";

// Zajednica, the player's fourth tab on the phone ("Belatronika — navigacija" ZajE, REDESIGN_PLAN.md package 4): only a
// way to the community's pages, nothing counted (answer 12). Burza igrača as the main card, then the rows: Igrači and
// Ekipe (the directories, today an admin's and an organizer's: what their pages check, DECISIONS 113), Rejting (a signed-in
// player's) and Karta (everyone). Public. The computer goes to its Burza igrača.
export default function ZajednicaPage() {
  const router = useTransitionRouter();
  const signedIn = useAuthStore((s) => s.user != null);
  // the rows the pages behind them let in: Igrači checks player.directory, Ekipe team.edit (teams/page.tsx)
  const players = useCan("player.directory");
  const teams = useCan("team.edit");
  const [picking, setPicking] = useState(false);

  return (
    <PlayerTabPage tab="zajednica" title="Zajednica" desktopHref="/burza">
      <Box component="section" aria-labelledby="zajednica-burza" sx={{flex: "none", borderRadius: "24px", background: color.navy, color: color.white, p: "18px", display: "flex", flexDirection: "column", gap: "12px"}}>
        <Box component="h2" id="zajednica-burza" sx={{m: 0, fontSize: 12.5, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase", color: color.cream}}>
          Burza igrača
        </Box>
        <Box component="p" sx={{m: 0, fontSize: 15, lineHeight: 1.4, color: tint.white[70]}}>
          Zamjene, partneri i igrači koji su slobodni.
        </Box>
        <Box sx={{display: "flex", gap: "8px"}}>
          <Box component={TransitionLink} href="/burza" sx={{...burzaButton, background: color.white, color: color.ink}}>
            Otvori Burzu
          </Box>
          <Box component="button" type="button" onClick={() => setPicking(true)} sx={{...burzaButton, color: color.white, boxShadow: `inset 0 0 0 1.5px ${tint.white[55]}`, "& svg": {fontSize: 18}}}>
            <AddRoundedIcon aria-hidden />
            Objavi oglas
          </Box>
        </Box>
      </Box>

      <Card component="nav" aria-label="Zajednica" sx={{p: 0, overflow: "hidden"}}>
        {players && <Row href="/players" icon={<PersonOutlineRoundedIcon />} title="Igrači" sub="Imenik igrača" />}
        {teams && <Row href="/teams" icon={<GroupsOutlinedIcon />} title="Ekipe" sub="Sve ekipe i njihovi igrači" />}
        {signedIn && <RatingRow />}
        <Row href="/zajednica/karta" icon={<PlaceOutlinedIcon />} title="Karta" sub="Gdje se igraju lige i turniri" />
      </Card>

      <KindPicker
        open={picking}
        onClose={() => setPicking(false)}
        onPick={(href) => {
          setPicking(false);
          router.push(href);
        }}
        desktop={false}
        anchor={null}
      />
    </PlayerTabPage>
  );
}

const burzaButton = {
  ...buttonBase,
  flex: 1,
  minWidth: 0,
  height: 48,
  borderRadius: "24px",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: "6px",
  fontSize: 15,
  fontWeight: 700,
  textDecoration: "none",
} as const;

// Rejting with the player's place and rating (only a signed-in player's: Rejting needs a login)
function RatingRow() {
  const {me} = useMyRating();
  return <Row href="/ratings" icon={<LeaderboardRoundedIcon />} title="Rejting" sub={me ? `Ti si ${me.rank}. · ${me.rating}` : "Poredak svih igrača"} />;
}

// a row of the card: a cream tile with the icon, the page's name and a line under it, and the chevron
function Row({href, icon, title, sub}: {href: string; icon: React.ReactNode; title: string; sub: string}) {
  return (
    <Box
      component={TransitionLink}
      href={href}
      sx={{...buttonBase, display: "flex", alignItems: "center", gap: "12px", p: "11px 16px", textAlign: "left", textDecoration: "none", color: color.ink, "& + &": {borderTop: `1px solid ${tint.navy[8]}`}}}
    >
      <Box component="span" aria-hidden sx={{width: 40, height: 40, flex: "none", borderRadius: "12px", background: color.cream, color: color.navy, display: "flex", alignItems: "center", justifyContent: "center", "& svg": {fontSize: 22}}}>
        {icon}
      </Box>
      <Box component="span" sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px"}}>
        <Box component="strong" sx={{fontSize: 15, fontWeight: 700}}>
          {title}
        </Box>
        <Box component="span" sx={{fontSize: 13, color: color.muted, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis"}}>
          {sub}
        </Box>
      </Box>
      <ChevronRightRoundedIcon aria-hidden sx={{fontSize: 22, color: color.faint}} />
    </Box>
  );
}
