"use client";

import {KindPicker} from "@/app/burza/ui/BurzaParts";
import useCan from "@/app/_hooks/useCan";
import {useMyRating} from "@/app/_hooks/useRatings";
import {useAllComplaints, useMyComplaints} from "@/app/_hooks/useZalbe";
import {NO_COMPLAINTS, waitingCount, zajednicaRow} from "@/app/_lib/zalbe/rules";
import {TransitionLink, useTransitionRouter} from "@/app/_lib/viewTransitions";
import {telHref, whatsappHref} from "@/app/_lib/phone";
import useAuthStore from "@/app/_store/authStore";
import {color, tint} from "@/app/_styles/tokens";
import {PlayerTabPage} from "@/app/_ui/shell/PlayerTabPage";
import {buttonBase, Card, SectionLabel} from "@/app/_ui/sp";
import {CountBadge} from "@/app/_ui/zalbe/ZalbeParts";
import MenuBookOutlinedIcon from "@mui/icons-material/MenuBookOutlined";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import CallRoundedIcon from "@mui/icons-material/CallRounded";
import ChatRoundedIcon from "@mui/icons-material/ChatRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import GroupsOutlinedIcon from "@mui/icons-material/GroupsOutlined";
import HelpOutlineRoundedIcon from "@mui/icons-material/HelpOutlineRounded";
import LeaderboardOutlinedIcon from "@mui/icons-material/LeaderboardOutlined";
import PersonOutlineRoundedIcon from "@mui/icons-material/PersonOutlineRounded";
import PlaceOutlinedIcon from "@mui/icons-material/PlaceOutlined";
import {Box} from "@mui/material";
import React, {useId, useState} from "react";

// Zajednica, the player's fourth tab on the phone ("Belatronika — navigacija" ZajE, REDESIGN_PLAN.md package 4): only a
// way to the community's pages, nothing counted (answer 12). Burza igrača as the main card, then the rows: Igrači and
// Ekipe (to read, for a signed-in player: DECISIONS 114), Rejting (a signed-in player's) and Karta (everyone). Last the
// section "Javi se adminu" (DECISIONS 177): first Žalbe / prijedlozi (a signed-in player's, DECISIONS 167: the one row
// with a count, of the admin's new answers), then Pitanja (everyone), a row that opens to the admin's name and number,
// to call or write on WhatsApp. Public.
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
      </Card>

      <Box component="section" aria-labelledby="zajednica-admin" sx={{flex: "none", display: "flex", flexDirection: "column", gap: "8px"}}>
        <Box sx={{display: "flex", flexDirection: "column", gap: "2px", px: "6px"}}>
          <SectionLabel id="zajednica-admin" sx={{px: 0}}>
            Javi se adminu
          </SectionLabel>
          <Box component="p" sx={{m: 0, fontSize: 13.5, lineHeight: 1.35, color: color.muted, textWrap: "pretty"}}>
            Žalbe, prijedlozi i pitanja za lige i turnire
          </Box>
        </Box>
        <Card sx={{p: 0, overflow: "hidden", "& > * + *": {borderTop: `1px solid ${tint.navy[8]}`}}}>
          {signedIn && <ComplaintsRow />}
          <QuestionsRow />
        </Card>
      </Box>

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

// who answers the questions (the user, 17.12.)
const QUESTIONS_CONTACT = {name: "Lovro Krčelić", phone: "+385 99 571 3133"};

// Pitanja: closed, a row like the card's above with a chevron; open, the line, the name and the number, and Nazovi /
// WhatsApp like the tournament organizer's card (DayParts OrganizerCard)
function QuestionsRow() {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const link = {...buttonBase, flex: 1, height: 46, borderRadius: "14px", display: "flex", alignItems: "center", justifyContent: "center", gap: "6px", fontSize: 15, fontWeight: 700, textDecoration: "none", "& svg": {fontSize: 20}} as const;
  return (
    <Box>
      <Box
        component="button"
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        sx={{...buttonBase, width: "100%", display: "flex", alignItems: "center", gap: "12px", p: "11px 16px", textAlign: "left", color: color.ink}}
      >
        <Box component="span" aria-hidden sx={{width: 40, height: 40, flex: "none", borderRadius: "12px", background: color.cream, color: color.navy, display: "flex", alignItems: "center", justifyContent: "center", "& svg": {fontSize: 22}}}>
          <HelpOutlineRoundedIcon />
        </Box>
        <Box component="span" sx={{flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px"}}>
          <Box component="strong" sx={{fontSize: 15, fontWeight: 700}}>
            Pitanja
          </Box>
          <Box component="span" sx={{fontSize: 13, color: color.muted, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis"}}>
            Kome se javiti za sve upite
          </Box>
        </Box>
        <ExpandMoreRoundedIcon aria-hidden sx={{fontSize: 22, color: color.faint, transition: "transform .2s", transform: open ? "rotate(180deg)" : "none"}} />
      </Box>
      {open && (
        <Box id={panelId} sx={{p: "4px 16px 16px", display: "flex", flexDirection: "column", gap: "12px"}}>
          <Box component="p" sx={{m: 0, fontSize: 15, lineHeight: 1.4, color: color.ink2, textWrap: "pretty"}}>
            Za sve upite pošaljite WhatsApp poruku ili nazovite.
          </Box>
          <Box sx={{display: "flex", flexDirection: "column"}}>
            <Box component="span" sx={{fontSize: 15, fontWeight: 700}}>
              {QUESTIONS_CONTACT.name}
            </Box>
            <Box component="span" sx={{fontSize: 14, color: color.ink2}}>
              {QUESTIONS_CONTACT.phone}
            </Box>
          </Box>
          <Box sx={{display: "flex", gap: "8px"}}>
            <Box component="a" href={telHref(QUESTIONS_CONTACT.phone)} sx={{...link, background: color.navy, color: color.white}}>
              <CallRoundedIcon aria-hidden />
              Nazovi
            </Box>
            <Box component="a" href={whatsappHref(QUESTIONS_CONTACT.phone)} target="_blank" rel="noopener noreferrer" sx={{...link, background: color.paper, color: color.navy}}>
              <ChatRoundedIcon aria-hidden />
              WhatsApp
            </Box>
          </Box>
        </Box>
      )}
    </Box>
  );
}

// Rejting with the player's place and rating (only a signed-in player's: Rejting needs a login)
function RatingRow() {
  const {me} = useMyRating();
  return <Row href="/ratings" icon={<LeaderboardOutlinedIcon />} title="Rejting" sub={me ? `Ti si ${me.rank}. · ${me.rating}` : "Poredak svih igrača"} />;
}

// Žalbe / prijedlozi: what is new in the player's complaints (rules.ts zajednicaRow); for the admin, how many wait
function ComplaintsRow() {
  const manages = useCan("complaint.manage");
  const mine = useMyComplaints({enabled: !manages});
  const all = useAllComplaints();
  if (manages) {
    const n = all.rows ? waitingCount(all.rows) : 0;
    return <Row href="/zalbe" icon={<MenuBookOutlinedIcon />} title="Žalbe / prijedlozi" sub={all.rows ? (n > 0 ? `${n} čeka odgovor` : "Nijedna ne čeka odgovor") : "Žalbe igrača"} badge={n} />;
  }
  const {sub, badge} = mine.rows ? zajednicaRow(mine.rows) : {sub: NO_COMPLAINTS, badge: 0};
  return <Row href="/zalbe" icon={<MenuBookOutlinedIcon />} title="Žalbe / prijedlozi" sub={sub} badge={badge} />;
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
