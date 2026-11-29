"use client";

import useIsDesktop from "@/app/_hooks/useIsDesktop";
import useManagePhone from "@/app/_hooks/useManagePhone";
import {PlayersDirectoryPhone, PlayersListPhone} from "@/app/_ui/admin/DirectoryPhone";
import {AdminIndex} from "@/app/_ui/profiles/Directory";
import useAuthStore from "@/app/_store/authStore";

// Igrači (admin; the nav drawer's "Igrači"): on the desktop the directory opens the first player in it; an admin's
// phone gets its own Igrači list (DECISIONS #59). Any other signed-in player's phone gets the list to read (Zajednica,
// DECISIONS 114); the computer sends a player to Početna, as before.
export default function PlayersRoute() {
  const adminPhone = useManagePhone("player.directory");
  const signedIn = useAuthStore((s) => s.user != null);
  const isDesktop = useIsDesktop();
  if (adminPhone) return <PlayersDirectoryPhone />;
  if (signedIn && !isDesktop) return <PlayersListPhone />;
  return <AdminIndex kind="players" />;
}
