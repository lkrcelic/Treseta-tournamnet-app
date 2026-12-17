"use client";

import LeagueNightOverview from "@/app/_ui/zavrseno/LeagueNightOverview";
import {useParams} from "next/navigation";

// A played league night's start screen (Završeno natjecanje, DECISIONS 176)
export default function LeagueNight() {
  const params = useParams<{leagueId: string; date: string}>();
  return <LeagueNightOverview leagueId={Number(params.leagueId)} date={params.date} />;
}
