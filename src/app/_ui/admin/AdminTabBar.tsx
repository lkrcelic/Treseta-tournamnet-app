"use client";

import {TabBar} from "@/app/_ui/sp/TabBar";
import EventOutlinedIcon from "@mui/icons-material/EventOutlined";
import EventRoundedIcon from "@mui/icons-material/EventRounded";
import GroupsOutlinedIcon from "@mui/icons-material/GroupsOutlined";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
import HandshakeOutlinedIcon from "@mui/icons-material/HandshakeOutlined";
import HandshakeRoundedIcon from "@mui/icons-material/HandshakeRounded";
import LeaderboardOutlinedIcon from "@mui/icons-material/LeaderboardOutlined";
import LeaderboardRoundedIcon from "@mui/icons-material/LeaderboardRounded";
import MilitaryTechOutlinedIcon from "@mui/icons-material/MilitaryTechOutlined";
import MilitaryTechRoundedIcon from "@mui/icons-material/MilitaryTechRounded";
import PersonOutlineRoundedIcon from "@mui/icons-material/PersonOutlineRounded";
import PersonRoundedIcon from "@mui/icons-material/PersonRounded";
import type {Capability} from "@/app/_lib/auth/permissions";
import useAuthStore, {userCan} from "@/app/_store/authStore";
import React from "react";

export type AdminTab = "vecer" | "turniri" | "rejting" | "ekipe" | "igraci" | "sponzori";

// cap: the tab is there only for whoever may use that screen, as the computer's menu does (DECISIONS #86), so an
// organizer's bar holds Turniri, Ekipe and Igrači and none of the league's
const TABS: {key: AdminTab; label: string; href: string; cap: Capability; icon: React.ReactNode; iconOn: React.ReactNode}[] = [
  {key: "vecer", label: "Večer", href: "/", cap: "league.manage", icon: <EventOutlinedIcon />, iconOn: <EventRoundedIcon />},
  {key: "turniri", label: "Turniri", href: "/turniri/upravljanje", cap: "tournament.manage.own", icon: <MilitaryTechOutlinedIcon />, iconOn: <MilitaryTechRoundedIcon />},
  {key: "rejting", label: "Rejting", href: "/ratings", cap: "rating.manage", icon: <LeaderboardOutlinedIcon />, iconOn: <LeaderboardRoundedIcon />},
  {key: "ekipe", label: "Ekipe", href: "/teams", cap: "team.edit", icon: <GroupsOutlinedIcon />, iconOn: <GroupsRoundedIcon />},
  {key: "igraci", label: "Igrači", href: "/players", cap: "player.directory", icon: <PersonOutlineRoundedIcon />, iconOn: <PersonRoundedIcon />},
  {key: "sponzori", label: "Sponzori", href: "/sponzori", cap: "sponsor.manage", icon: <HandshakeOutlinedIcon />, iconOn: <HandshakeRoundedIcon />},
];

// The management bottom bar on the phone (admin-mobile design; Turniri from "Turniri admin" M1): Večer, Turniri,
// Rejting, Ekipe, Igrači and Sponzori, each shown only to whoever may use it, on the six screens it opens (TabBar).
export function AdminTabBar({active}: {active: AdminTab}) {
  const user = useAuthStore((s) => s.user);
  return <TabBar label="Admin" tabs={TABS.filter((t) => userCan(user, t.cap))} active={active} />;
}
