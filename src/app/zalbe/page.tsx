"use client";

import useCan from "@/app/_hooks/useCan";
import AdminZalbe from "@/app/_ui/zalbe/AdminZalbe";
import MojeZalbe from "@/app/_ui/zalbe/MojeZalbe";
import useAuthStore from "@/app/_store/authStore";
import {Suspense} from "react";

// Knjiga žalbi (KNJIGA_ZALBI_PLAN.md): a player's own complaints (Moje žalbe), or every player's for whoever manages
// them (the admin's Žalbe). Needs a login (the middleware sends a guest to Prijava).
export default function ZalbePage() {
  const signedIn = useAuthStore((s) => s.user != null);
  const manages = useCan("complaint.manage");
  if (!signedIn) return null;
  // the admin's list reads the picked complaint from the address (useSearchParams)
  return manages ? (
    <Suspense fallback={null}>
      <AdminZalbe />
    </Suspense>
  ) : (
    <MojeZalbe />
  );
}
