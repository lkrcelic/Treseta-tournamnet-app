"use client";

import {KindPicker} from "@/app/burza/ui/BurzaParts";
import useCan from "@/app/_hooks/useCan";
import {useMyRating} from "@/app/_hooks/useRatings";
import {useAllComplaints, useMyComplaints} from "@/app/_hooks/useZalbe";
import {waitingCount, zajednicaRow} from "@/app/_lib/zalbe/rules";
import {TransitionLink, useTransitionRouter} from "@/app/_lib/viewTransitions";
import useAuthStore from "@/app/_store/authStore";
import {color, tint} from "@/app/_styles/tokens";
import {PlayerTabPage} from "@/app/_ui/shell/PlayerTabPage";
import {buttonBase, Card} from "@/app/_ui/sp";
import {CountBadge} from "@/app/_ui/zalbe/ZalbeParts";
import MenuBookOutlinedIcon from "@mui/icons-material/MenuBookOutlined";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import GroupsOutlinedIcon from "@mui/icons-material/GroupsOutlined";
import LeaderboardOutlinedIcon from "@mui/icons-material/LeaderboardOutlined";
import PersonOutlineRoundedIcon from "@mui/icons-material/PersonOutlineRounded";
import PlaceOutlinedIcon from "@mui/icons-material/PlaceOutlined";
import {Box} from "@mui/material";
import React, {useState} from "react";

// Zajednica, the player's fourth tab on the phone ("Belatronika — navigacija" ZajE, REDESIGN_PLAN.md package 4): only a
// way to the community's pages, nothing counted (answer 12). Burza igrača as the main card, then the rows: Igrači and
// Ekipe (to read, for a signed-in player: DECISIONS 114), Rejting (a signed-in player's), Karta (everyone) and, last,
// Knjiga žalbi (a signed-in player's, DECISIONS 167: the one row with a count, of the admin's new answers). Public.
// The computer goes to its Burza igrača.
export default function ZajednicaPage() {
  const router = useTransitionRouter();
  const signedIn = useAuthStore((s) => s.user != null);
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
        {signedIn && <Row href="/players" icon={<PersonOutlineRoundedIcon />} title="Igrači" sub="Imenik igrača" />}
        {signedIn && <Row href="/teams" icon={<GroupsOutlinedIcon />} title="Ekipe" sub="Sve ekipe i njihovi igrači" />}
        {signedIn && <RatingRow />}
        <Row href="/zajednica/karta" icon={<PlaceOutlinedIcon />} title="Karta" sub="Gdje se igraju lige i turniri" />
        {signedIn && <ComplaintsRow />}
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
  return <Row href="/ratings" icon={<LeaderboardOutlinedIcon />} title="Rejting" sub={me ? `Ti si ${me.rank}. · ${me.rating}` : "Poredak svih igrača"} />;
}

// Knjiga žalbi: what is new in the player's complaints (rules.ts zajednicaRow); for the admin, how many wait
function ComplaintsRow() {
  const manages = useCan("complaint.manage");
  const mine = useMyComplaints({enabled: !manages});
  const all = useAllComplaints();
  if (manages) {
    const n = all.rows ? waitingCount(all.rows) : 0;
    return <Row href="/zalbe" icon={<MenuBookOutlinedIcon />} title="Žalbe" sub={all.rows ? (n > 0 ? `${n} čeka odgovor` : "Nijedna ne čeka odgovor") : "Žalbe igrača"} badge={n} />;
  }
  const {sub, badge} = mine.rows ? zajednicaRow(mine.rows) : {sub: "Pošalji žalbu adminu", badge: 0};
  return <Row href="/zalbe" icon={<MenuBookOutlinedIcon />} title="Knjiga žalbi" sub={sub} badge={badge} />;
}

// a row of the card: a cream tile with the icon, the page's name and a line under it, and the chevron
// (badge: the red count before the chevron, when there is something new)
function Row({href, icon, title, sub, badge = 0}: {href: string; icon: React.ReactNode; title: string; sub: string; badge?: number}) {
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
      {badge > 0 && <CountBadge n={badge} label={`${badge} novo`} />}
      <ChevronRightRoundedIcon aria-hidden sx={{fontSize: 22, color: color.faint}} />
    </Box>
  );
}
