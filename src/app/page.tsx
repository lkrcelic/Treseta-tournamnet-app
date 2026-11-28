"use client";

import useIsDesktop from "@/app/_hooks/useIsDesktop";
import useAuthStore from "@/app/_store/authStore";
import AdminTonight from "@/app/_ui/admin/AdminTonight";
import DesktopHome from "@/app/_ui/home/DesktopHome";
import GuestHome from "@/app/_ui/home/GuestHome";
import PhoneHome from "@/app/_ui/home/PhoneHome";
import useManagePhone from "@/app/_hooks/useManagePhone";
import TournamentsPhone from "@/app/_ui/tournaments/admin/TournamentsPhone";

// Početna; an admin's phone opens on Večer lige instead (admin-mobile 01), unless they switched to "Prikaz igrača".
// Someone who runs tournaments but not the league (an organizer, DECISIONS #86) has no Večer lige, so their phone
// opens on their Turniri — the screen their bottom bar starts from. Someone without an account gets the guest's
// Početna ("Gost i poziv" G1, G2), on the phone and the computer.
export default function Home() {
  const isDesktop = useIsDesktop();
  const leaguePhone = useManagePhone("league.manage");
  const tournamentPhone = useManagePhone("tournament.manage.own");
  const signedIn = useAuthStore((s) => s.user != null);
  // a guest's phone gets the player's Početna in status 1 (REDESIGN_PLAN.md package 2); the computer keeps GuestHome
  if (!signedIn) return isDesktop ? <GuestHome /> : <PhoneHome />;
  if (isDesktop) return <DesktopHome />;
  if (leaguePhone) return <AdminTonight />;
  return tournamentPhone ? <TournamentsPhone /> : <PhoneHome />;
}
