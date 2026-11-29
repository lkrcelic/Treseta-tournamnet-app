"use client";

import useIsDesktop from "@/app/_hooks/useIsDesktop";
import useManagePhone from "@/app/_hooks/useManagePhone";
import useAuthStore from "@/app/_store/authStore";
import {TeamsDirectoryPhone, TeamsListPhone} from "@/app/_ui/admin/DirectoryPhone";
import NewTeamPhone from "@/app/_ui/admin/NewTeamPhone";
import {AdminIndex} from "@/app/_ui/profiles/Directory";
import {NewTeamPage} from "@/app/_ui/profiles/NewTeamPage";
import {useSearchParams} from "next/navigation";
import {Suspense} from "react";

// Ekipe (admin, desktop; the nav drawer's "Ekipe"): the directory opens the first team in it. ?new=1 is "Nova ekipa"
// (the directory's button; Upravljanje ligom adds &league=<id> so the team joins that league). Whoever may edit teams
// gets, on the phone, the phone's Ekipe and Nova ekipa; any other signed-in player's phone the list to read (Zajednica,
// DECISIONS 114). The computer sends a player to Početna, as before.
function Teams() {
  const params = useSearchParams();
  const leagueId = Number(params.get("league"));
  const listPhone = useManagePhone("team.edit");
  const newPhone = useManagePhone("team.create");
  const signedIn = useAuthStore((s) => s.user != null);
  const isDesktop = useIsDesktop();
  const league = Number.isInteger(leagueId) && leagueId > 0 ? leagueId : null;
  const isNew = params.get("new") === "1";
  // the management phone: its own Ekipe list and Nova ekipa (DECISIONS #59)
  if (isNew ? newPhone : listPhone) return isNew ? <NewTeamPhone leagueId={league} /> : <TeamsDirectoryPhone />;
  if (!isNew && signedIn && !isDesktop) return <TeamsListPhone />;
  return (
    <AdminIndex kind="teams">{params.get("new") === "1" ? <NewTeamPage leagueId={Number.isInteger(leagueId) && leagueId > 0 ? leagueId : null} /> : null}</AdminIndex>
  );
}

export default function TeamsRoute() {
  return (
    <Suspense>
      <Teams />
    </Suspense>
  );
}
