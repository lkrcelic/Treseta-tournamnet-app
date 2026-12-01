"use client";

import useHomeUnless from "@/app/_hooks/useHomeUnless";
import useManagePhone from "@/app/_hooks/useManagePhone";
import useIsDesktop from "@/app/_hooks/useIsDesktop";
import {DesktopOnlyNote} from "@/app/_ui/sp";
import NewTournamentDesktop from "@/app/_ui/tournaments/admin/NewTournamentDesktop";
import NewTournamentPhone from "@/app/_ui/tournaments/admin/NewTournamentPhone";

// Novi turnir (Claude Design "Turniri admin" A2, M10); ?kopiraj=<id> fills it in from that tournament. Anyone who may not
// make one is told on the phone it is made on the computer, and sent to Početna on the computer (issue #87)
export default function NewTournamentPage() {
  const isDesktop = useIsDesktop();
  const adminPhone = useManagePhone("tournament.create");
  const allowed = useHomeUnless("tournament.create", isDesktop);
  if (isDesktop) return allowed ? <NewTournamentDesktop /> : null;
  return adminPhone ? <NewTournamentPhone /> : <DesktopOnlyNote />;
}
