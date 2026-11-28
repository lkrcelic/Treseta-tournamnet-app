"use client";

import useIsDesktop from "@/app/_hooks/useIsDesktop";
import {Screen} from "@/app/_ui/sp";
import {PlayerHeader} from "@/app/_ui/shell/PlayerHeader";
import {type PlayerTab, PlayerTabBar} from "@/app/_ui/shell/PlayerTabBar";
import {useRouter} from "next/navigation";
import React, {useEffect} from "react";

// One of the player's tabs besides Početna (Natjecanja, Blok, Zajednica): its header, its content and the bottom bar.
// The redesign is for the phone only (REDESIGN_PLAN.md, answer 15): the computer has no such page and goes to its own
// page for the same thing (desktopHref) instead.
export function PlayerTabPage({tab, title, desktopHref, children}: {tab: Exclude<PlayerTab, "pocetna">; title: string; desktopHref: string; children: React.ReactNode}) {
  const isDesktop = useIsDesktop();
  const router = useRouter();
  useEffect(() => {
    if (isDesktop) router.replace(desktopHref);
  }, [isDesktop, desktopHref, router]);
  if (isDesktop) return null;
  return (
    <Screen gap={12}>
      <PlayerHeader title={title} />
      {children}
      <PlayerTabBar active={tab} />
    </Screen>
  );
}
