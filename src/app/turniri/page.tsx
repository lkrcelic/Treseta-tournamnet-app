"use client";

import useNavStack from "@/app/_hooks/useNavStack";
import {PageBar} from "@/app/_ui/sp";
import PlayerFrame from "@/app/_ui/tournaments/PlayerFrame";
import TournamentsOverview from "@/app/_ui/tournaments/TournamentsOverview";

// Turniri on its own (the desktop menu, a shared link): what Početna's Turniri tab shows, without Burza igrača. Public.
export default function TournamentsPage() {
  const nav = useNavStack("Turniri", "/");
  return (
    <PlayerFrame>
      <PageBar title="Turniri" nav={nav} />
      <TournamentsOverview />
    </PlayerFrame>
  );
}
