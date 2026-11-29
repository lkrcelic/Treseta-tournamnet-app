"use client";

import useNavStack from "@/app/_hooks/useNavStack";
import {PlayerPageTop} from "@/app/_ui/sp";
import PlayerFrame from "@/app/_ui/tournaments/PlayerFrame";
import TournamentsOverview from "@/app/_ui/tournaments/TournamentsOverview";

// Turniri on its own (the desktop menu, a shared link): the tournaments' overview, without Burza igrača. Public.
export default function TournamentsPage() {
  const nav = useNavStack("Turniri", "/");
  return (
    <PlayerFrame>
      <PlayerPageTop kind="Turniri" title="Turniri" size={34} nav={nav} />
      <TournamentsOverview />
    </PlayerFrame>
  );
}
