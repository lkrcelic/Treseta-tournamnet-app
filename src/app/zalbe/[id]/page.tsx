"use client";

import useCan from "@/app/_hooks/useCan";
import useIsDesktop from "@/app/_hooks/useIsDesktop";
import useNavStack from "@/app/_hooks/useNavStack";
import useAuthStore from "@/app/_store/authStore";
import {DesktopShell, PageBar, Screen} from "@/app/_ui/sp";
import {ZalbaThread} from "@/app/_ui/zalbe/ZalbaThread";
import {Box} from "@mui/material";
import {useRouter} from "next/navigation";
import React, {useEffect} from "react";

// One complaint (canvas Z6/Z7, the admin's ZA2): its author's or the admin's. The admin's computer shows it beside the
// list instead (/zalbe?z=<id>).
export default function ZalbaPage({params}: {params: {id: string}}) {
  const id = Number(params.id);
  const isDesktop = useIsDesktop();
  const manages = useCan("complaint.manage");
  const signedIn = useAuthStore((s) => s.user != null);
  const router = useRouter();
  const nav = useNavStack("Žalba", "/zalbe");
  const toPane = isDesktop && manages;
  useEffect(() => {
    if (toPane) router.replace(`/zalbe?z=${params.id}`);
  }, [toPane, params.id, router]);
  if (!signedIn || toPane) return null;

  if (isDesktop) {
    return (
      <DesktopShell active="complaints" back={{label: "Žalbe / prijedlozi", href: "/zalbe"}} title="Žalba">
        <Box sx={{width: "100%", maxWidth: 560, flex: 1, minHeight: 0, display: "flex", flexDirection: "column", gap: "12px", px: "20px", boxSizing: "border-box"}}>
          <ZalbaThread id={id} />
        </Box>
      </DesktopShell>
    );
  }
  return (
    <Screen fill gap={12}>
      <PageBar title="Žalba" nav={nav} />
      <ZalbaThread id={id} />
    </Screen>
  );
}
