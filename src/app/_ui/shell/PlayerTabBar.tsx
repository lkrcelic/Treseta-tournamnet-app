"use client";

import useIsDesktop from "@/app/_hooks/useIsDesktop";
import useAuthStore from "@/app/_store/authStore";
import useLiveNowStore from "@/app/_store/liveNowStore";
import {TabBar, type TabBarItem} from "@/app/_ui/sp/TabBar";
import EmojiEventsOutlinedIcon from "@mui/icons-material/EmojiEventsOutlined";
import EmojiEventsRoundedIcon from "@mui/icons-material/EmojiEventsRounded";
import GroupsOutlinedIcon from "@mui/icons-material/GroupsOutlined";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
import HomeOutlinedIcon from "@mui/icons-material/HomeOutlined";
import HomeRoundedIcon from "@mui/icons-material/HomeRounded";
import {SvgIcon} from "@mui/material";

export type PlayerTab = "pocetna" | "natjecanja" | "blok" | "zajednica";

// the score sheet of Bela blok as the canvas draws it (two columns of marks); MUI has no such icon
function BlokIcon({on}: {on: boolean}) {
  return (
    <SvgIcon viewBox="0 0 24 24" sx={{fill: "none", stroke: "currentColor", strokeWidth: on ? 2.2 : 2, strokeLinecap: "round", strokeLinejoin: "round"}}>
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <path d="M12 3v18M8 8h1.5M8 12h1.5M14.5 8H16M14.5 12H16" />
    </SvgIcon>
  );
}

const TABS: TabBarItem<PlayerTab>[] = [
  {key: "pocetna", label: "Početna", href: "/", icon: <HomeOutlinedIcon />, iconOn: <HomeRoundedIcon />},
  {key: "natjecanja", label: "Natjecanja", href: "/natjecanja", icon: <EmojiEventsOutlinedIcon />, iconOn: <EmojiEventsRoundedIcon />},
  {key: "blok", label: "Blok", href: "/blok", icon: <BlokIcon on={false} />, iconOn: <BlokIcon on />},
  {key: "zajednica", label: "Zajednica", href: "/zajednica", icon: <GroupsOutlinedIcon />, iconOn: <GroupsRoundedIcon />},
];

// The player's bottom bar on the phone ("Belatronika — navigacija", REDESIGN_PLAN.md package 1): Početna, Natjecanja,
// Blok and Zajednica, for a guest too ("1a-gost"). Natjecanja has the red dot while the player's own competition is
// played (liveNowStore, set by Početna's status 3). No count on Zajednica for now (the plan's answer 12). The
// redesign is for the phone only: the computer keeps its desktop menu, so there is no bar there.
export function PlayerTabBar({active}: {active: PlayerTab}) {
  const isDesktop = useIsDesktop();
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const live = useLiveNowStore((s) => userId != null && s.userId === userId && s.live);
  if (isDesktop) return null;
  const tabs = TABS.map((t) => (t.key === "natjecanja" && live ? {...t, dot: "igraš uživo"} : t));
  return <TabBar label="Glavna" tabs={tabs} active={active} />;
}
